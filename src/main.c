/*
 * Payload Manager Core - Main Entry Point
 *
 * This is a native PS5 ELF daemon that hosts a web server
 * to manage payloads and system settings.
 *
 * All HTTP routing lives in http_server.c.
 * This file handles: process init, signal setup, MHD lifecycle, and watchdog.
 */

#include <microhttpd.h>
#include <signal.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/syscall.h>
#include <sys/sysctl.h>
#include <unistd.h>

#include "pldmgr.h"
#include "config.h"
#include "http_server.h"
#include "repository.h"
#include "slot.h"
#include "ps5_launcher.h"
#include "app_installer.h"
#include "process_mgr.h"
#include "log_server.h"
#include "bundled_services.h"

#define DEFAULT_PORT MENU_PORT

/* Defined in http_server.c — set to 0 by /shutdown route */
extern volatile int http_keep_running;

static volatile sig_atomic_t resume_flag = 0;

static void handle_sigcont(int sig) { resume_flag = 1; }

/* PS5 System Calls (Internal) */
extern int sceNetCtlInit();
extern int sceUserServiceInitialize(void *);

__attribute__((used)) volatile const char pldmgr_version_sig[] = "PLDMGR_VER:" MENU_VERSION;

static struct MHD_Daemon *start_http_daemon(unsigned int port) {
    log_stream_start();
    struct MHD_Daemon *daemon = MHD_start_daemon(
        MHD_USE_THREAD_PER_CONNECTION | MHD_USE_DEBUG, port,
        NULL, NULL, &http_on_request, NULL,
        MHD_OPTION_NOTIFY_COMPLETED, &http_request_completed, NULL,
        MHD_OPTION_THREAD_STACK_SIZE, (size_t)(1024 * 1024),
        MHD_OPTION_END);
    if (!daemon) log_stream_stop();
    return daemon;
}

static void stop_http_daemon(struct MHD_Daemon *daemon) {
    log_stream_stop();
    MHD_stop_daemon(daemon);
}

/* Apply the conservative 85°C automatic fan target at manager startup.
 * fan_target is a one-shot profile: it updates the PS5 thermal controller
 * target and exits; it does not pin the fan to a fixed RPM. */
static void apply_default_fan_profile(void) {
    SlotMeta *slots = NULL;
    size_t count = 0;
    if (slot_list_all(&slots, &count) != 0) {
        pldmgr_log("[PLDMGR] Could not inspect installed fan profiles.\n");
        return;
    }
    const char *profile = "RAYAN-AFZAR-fan_target_t85c.elf";
    int found = 0;
    for (size_t i = 0; i < count; i++) {
        if (strcmp(slots[i].filename, profile) == 0) {
            found = 1;
            pldmgr_log("[PLDMGR] Applying default automatic fan target (85°C).\n");
            if (ps5_launch_elf(slots[i].payload_path) != 0)
                pldmgr_log("[PLDMGR] Automatic fan profile launch failed.\n");
            break;
        }
    }
    if (!found)
        pldmgr_log("[PLDMGR] Default fan profile is not installed; keeping stock fan target.\n");
    slot_free_all(slots);
}


/* Keep the bundled PS5 System Monitor available without a separate install
 * action. The manager restarts it if it exits while the manager is running. */
static int system_monitor_is_running(void) {
    return process_find_pid("ps5-exporter.elf") > 0 ||
           process_find_pid("RAYAN-AFZAR-ps5-exporter.elf") > 0;
}
static void ensure_system_monitor_running(void) {
    if (system_monitor_is_running()) return;

    SlotMeta *slots = NULL;
    size_t count = 0;
    if (slot_list_all(&slots, &count) != 0) {
        pldmgr_log("[PLDMGR] Could not inspect bundled System Monitor.\n");
        return;
    }

    int found = 0;
    for (size_t i = 0; i < count; i++) {
        if (!strcmp(slots[i].filename, "RAYAN-AFZAR-ps5-exporter.elf")) {
            found = 1;
            pldmgr_log("[PLDMGR] Starting built-in PS5 System Monitor.\n");
            if (ps5_launch_elf(slots[i].payload_path) != 0)
                pldmgr_log("[PLDMGR] System Monitor auto-start failed; will retry.\n");
            break;
        }
    }
    if (!found)
        pldmgr_log("[PLDMGR] Bundled System Monitor is not present in storage.\n");
    slot_free_all(slots);
}

int main(int argc, char *argv[]) {
    struct MHD_Daemon *daemon;
    unsigned short port = DEFAULT_PORT;
    pid_t pid;

    syscall(SYS_thr_set_name, -1, "pldmgr.elf");

    while ((pid = process_find_pid("pldmgr.elf")) > 0) {
        if (kill(pid, SIGKILL)) {
            pldmgr_log("[PLDMGR] kill failed for pid %d\n", pid);
            break;
        }
        sleep(1);
    }

    pldmgr_log("[PLDMGR] Starting Payload Manager v%s on port %d...\n",
               pldmgr_version_sig + 11, port);

    if (slot_storage_recover() != 0) {
        pldmgr_log("[PLDMGR] Storage recovery failed; startup stopped to preserve payloads.\n");
        return 1;
    }

    /* Run one-time migration to layout v2 if needed */
    slot_migrate_legacy();

    /* Install the offline service bundle embedded in this manager ELF. */
    if (bundled_services_install() != 0)
        pldmgr_log("[PLDMGR] One or more bundled services could not be staged.\n");

    /* If an older manager imported this ELF as an ordinary payload, promote it
     * now that the new manager has been executed once. */
    int promotion_result = repository_promote_installed_manager();
    if (promotion_result > 0)
        pldmgr_log("[PLDMGR] This manager is now installed as the canonical boot payload.\\n");
    else if (promotion_result < 0)
        pldmgr_log("[PLDMGR] First-run manager promotion failed; keeping existing boot payload.\\n");

    /* Clean stale files only after a valid canonical manager image exists. */
    if (repository_cleanup_manager_directory() != 0)
        pldmgr_log("[PLDMGR] Manager directory cleanup skipped or incomplete.\\n");

    /* The loader transfer may encounter a closed socket before services start. */
    signal(SIGPIPE, SIG_IGN);
    int bootstrap_result = repository_bootstrap_self_update_from_usb();
    if (bootstrap_result > 0)
        pldmgr_log("[PLDMGR] RAYAN AFZAR manager persisted for the next jailbreak.\n");
    char update_path[1024], update_version[64];
    if (repository_check_self_update(update_path, sizeof(update_path), update_version, sizeof(update_version))) {
        pldmgr_log("[PLDMGR] Handing off to self-update %s\n", update_version);
        if (ps5_launch_self_update(update_path) == 0) return 0;
        pldmgr_log("[PLDMGR] Self-update handoff failed; continuing startup.\n");
    }

    /* Initialize PS5 System Services */
    pldmgr_log("[PLDMGR] Initializing system services...\n");
    if (sceNetCtlInit() == 0) {
        pldmgr_log("[PLDMGR] Network Controller initialized.\n");
    }

    int user_prio = 256;
    if (sceUserServiceInitialize(&user_prio) == 0) {
        pldmgr_log("[PLDMGR] User Service initialized.\n");
    }

    /* Start bundled telemetry automatically; no repository install is needed. */
    ensure_system_monitor_running();

    /* Read startup config */
    PldmgrConfig cfg;
    config_read(&cfg);

    /* The default is enabled; users can disable startup fan-profile application
     * from Settings without touching the PS5's stock thermal controller. */
    if (cfg.auto_fan_control)
        apply_default_fan_profile();

    /* Install app if requested */
    if (cfg.auto_install_app) {
        pldmgr_install_app_if_needed();
    }

    /* Kill Disc Player if running (BD-JB host) and enabled in config */
    if (cfg.kill_disc_player) {
        ps5_kill_disc_player();
    }

    /* Signal Resilience */
    signal(SIGPIPE, SIG_IGN);
    signal(SIGHUP, SIG_IGN);
    signal(SIGTERM, SIG_IGN);
    signal(SIGALRM, SIG_IGN);
    signal(SIGCONT, handle_sigcont);

    /* Start the MHD daemon with a 1MB stack per connection thread */
    daemon = start_http_daemon(port);

    if (NULL == daemon) {
        pldmgr_log("[PLDMGR] Failed to start HTTP daemon!\n");
        pldmgr_notify("Error: HTTP Server Failed\nPort 8084 may be busy");
        return 1;
    }

    pldmgr_log("[PLDMGR] Server is running. Visit /shutdown to exit.\n");

    /* Try cache refresh */
    repository_ensure_fresh(1);

    /* Startup Notification - Only show if browser autostart is off */
    char current_ip[64] = "unknown";
    pldmgr_get_local_ip(current_ip, sizeof(current_ip));

    if (!cfg.auto_browser_open) {
        if (strcmp(current_ip, "unknown") != 0) {
            pldmgr_notify("Payload Manager v%s\nIP: %s\nPort: %d", MENU_VERSION,
                          current_ip, port);
        } else {
            pldmgr_notify("Payload Manager v%s\nWaiting for Network...", MENU_VERSION);
        }
    }

    /* Start Autoload Sequence (if config exists) */
    pldmgr_autoload_start();

    if (cfg.auto_browser_open) {
        char browser_url[128];
        snprintf(browser_url, sizeof(browser_url), "http://127.0.0.1:%d", port);
        ps5_launch_browser(browser_url);
    }

    /* Watchdog and main loop */
    int network_check_timer = 0;
    while (http_keep_running) {
        usleep(100000); /* 100ms sleep */

        /* Immediate Wake-up Recovery */
        if (resume_flag) {
            resume_flag = 0;
            pldmgr_log("[PLDMGR] Console resumed from standby. Restarting "
                       "server...\n");
            pldmgr_autoload_reset();

            /* Force full server restart — the old socket is likely dead */
            if (daemon)
                stop_http_daemon(daemon);

            usleep(1000000); /* 1s for network stack to stabilize */

            daemon = start_http_daemon(port);

            if (daemon) {
                /* Re-read current IP */
                if (pldmgr_get_local_ip(current_ip, sizeof(current_ip)) != 0)
                    strcpy(current_ip, "unknown");
                pldmgr_log("[PLDMGR] Server restarted after standby. IP: %s\n",
                           current_ip);
            } else {
                pldmgr_log("[PLDMGR] !!! Failed to restart server after standby!\n");
                pldmgr_notify("Payload Manager: Server restart failed after standby");
                strcpy(current_ip, "unknown");
            }

            /* Reset timer so we don't immediately re-check */
            network_check_timer = 0;
        }

        /* Network Watchdog (every 5 seconds) */
        if (++network_check_timer >= 50) {
            network_check_timer = 0;
            /* Recover the always-on telemetry exporter if it exits. */
            ensure_system_monitor_running();
            char new_ip[64] = "unknown";
            int has_ip = (pldmgr_get_local_ip(new_ip, sizeof(new_ip)) == 0);

            if (has_ip && (strcmp(new_ip, current_ip) != 0 ||
                           strcmp(current_ip, "unknown") == 0)) {
                pldmgr_log("[PLDMGR] Network state refresh: %s -> %s. Restarting "
                           "server...\n",
                           current_ip, new_ip);
                if (daemon)
                    stop_http_daemon(daemon);

                usleep(800000);

                daemon = start_http_daemon(port);

                if (daemon) {
                    strcpy(current_ip, new_ip);
                    pldmgr_log("[PLDMGR] Server restored on %s:%d\n", current_ip, port);
                    pldmgr_notify("Payload Manager: Service Restored\nIP: %s", current_ip);
                } else {
                    pldmgr_log("[PLDMGR] !!! Failed to restore server!\n");
                }
            } else if (!has_ip && strcmp(current_ip, "unknown") != 0) {
                pldmgr_log("[PLDMGR] Network lost (was %s). Restarting server "
                           "for loopback...\n", current_ip);
                strcpy(current_ip, "unknown");

                /* Restart daemon to ensure clean socket for loopback */
                if (daemon)
                    stop_http_daemon(daemon);

                usleep(300000);

                daemon = start_http_daemon(port);

                if (daemon) {
                    pldmgr_log("[PLDMGR] Server restarted after network loss "
                               "(loopback only)\n");
                } else {
                    pldmgr_log("[PLDMGR] !!! Failed to restart server after "
                               "network loss!\n");
                    pldmgr_notify("Payload Manager: Server restart failed");
                }
            }
        }
    }

    pldmgr_log("[PLDMGR] Shutting down...\n");
    pldmgr_autoload_stop();

    if (daemon)
        stop_http_daemon(daemon);

    sleep(1);

    return 0;
}
