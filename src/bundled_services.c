#include "bundled_services.h"

#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>

#include "pldmgr.h"
#include "payload_mgr.h"

#include "assets_bundle_nanodns.h"
#include "assets_bundle_monitor.h"
#include "assets_bundle_prefbar.h"
#include "assets_bundle_fan_65.h"
#include "assets_bundle_fan_70.h"
#include "assets_bundle_fan_75.h"
#include "assets_bundle_fan_80.h"
#include "assets_bundle_fan_85.h"
#include "assets_bundle_fan_reset.h"

typedef struct {
    const char *filename;
    const unsigned char *data;
    size_t size;
} BundledService;

static int write_all(int fd, const unsigned char *data, size_t size) {
    size_t offset = 0;
    while (offset < size) {
        ssize_t written = write(fd, data + offset, size - offset);
        if (written < 0 && errno == EINTR) continue;
        if (written <= 0) return -1;
        offset += (size_t)written;
    }
    return 0;
}

static int install_service(const BundledService *service) {
    static const unsigned char elf_magic[4] = {0x7f, 'E', 'L', 'F'};
    if (!service || !service->data || service->size < sizeof(elf_magic) ||
        memcmp(service->data, elf_magic, sizeof(elf_magic)) != 0) {
        pldmgr_log("[PLDMGR] Bundled service is missing or invalid: %s\n",
                   service && service->filename ? service->filename : "(unknown)");
        return -1;
    }

    char temporary[512];
    if (snprintf(temporary, sizeof(temporary), "%s/.bundle-XXXXXX", BASE_DATA_DIR) >=
        (int)sizeof(temporary)) return -1;
    int fd = mkstemp(temporary);
    if (fd < 0) return -1;

    int failed = fchmod(fd, 0600) || write_all(fd, service->data, service->size) ||
                 fsync(fd);
    if (close(fd)) failed = 1;
    if (failed) {
        unlink(temporary);
        return -1;
    }

    char message[256] = "";
    char slot[128] = "";
    int result = payload_mgr_import_to_storage_mode(
        service->filename, temporary, "replace", "bundled",
        "RAYAN AFZAR offline service bundle", message, sizeof(message),
        slot, sizeof(slot));
    unlink(temporary);
    if (result) {
        pldmgr_log("[PLDMGR] Could not stage bundled service %s: %s\n",
                   service->filename, message);
        return -1;
    }
    pldmgr_log("[PLDMGR] Offline service ready: %s (%s)\n",
               service->filename, slot);
    return 0;
}

int bundled_services_install(void) {
    static const BundledService services[] = {
        {"RAYAN-AFZAR-nanodns.elf", assets_bundle_nanodns, assets_bundle_nanodns_len},
        {"RAYAN-AFZAR-ps5-exporter.elf", assets_bundle_monitor, assets_bundle_monitor_len},
        {"RAYAN-AFZAR-PrefBar.elf", assets_bundle_prefbar, assets_bundle_prefbar_len},
        {"RAYAN-AFZAR-fan_target_t65c.elf", assets_bundle_fan_65, assets_bundle_fan_65_len},
        {"RAYAN-AFZAR-fan_target_t70c.elf", assets_bundle_fan_70, assets_bundle_fan_70_len},
        {"RAYAN-AFZAR-fan_target_t75c.elf", assets_bundle_fan_75, assets_bundle_fan_75_len},
        {"RAYAN-AFZAR-fan_target_t80c.elf", assets_bundle_fan_80, assets_bundle_fan_80_len},
        {"RAYAN-AFZAR-fan_target_t85c.elf", assets_bundle_fan_85, assets_bundle_fan_85_len},
        {"RAYAN-AFZAR-fan_target_reset.elf", assets_bundle_fan_reset, assets_bundle_fan_reset_len}
    };
    int failures = 0;
    for (size_t i = 0; i < sizeof(services) / sizeof(services[0]); i++)
        if (install_service(&services[i])) failures++;
    return failures ? -1 : 0;
}
