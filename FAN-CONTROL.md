# RAYAN AFZAR Fan Control Center

The dashboard's Fan Control Center uses the upstream `drakmor/fan_target` payload profiles. The profiles set the PS5 automatic fan controller's target temperature to 65, 70, 75, 80, or 85°C.

**This is automatic fan-curve target control, not a fixed RPM/manual fan-speed slider.** The PS5's own thermal controller continues to choose fan duty based on temperature and its hardware profile. Applying another target profile replaces the previous `fan_target.elf` instance. Use **RESET 91°** to restore the stock 91°C target. The reset payload applies that target once and exits; it does not leave a background process running.

## Build and install

Run the GitHub Actions workflow **Build RAYAN AFZAR PS5 Fan Control Profiles**, then download the artifact `RAYAN-AFZAR-PS5-Fan-Control-Profiles`. Upload the desired `fan_target_XXc.elf` file to Payload Manager. The dashboard detects installed profiles and exposes them in the Fan Control Center selector. The artifact also includes `fan_target_reset.elf`, a one-shot action that restores the stock 91°C automatic target and exits.

Start with 85°C if unsure. Lower targets make the automatic fan respond earlier and generally run faster. Fan noise and temperatures vary by PS5 model, ambient temperature, and workload. Do not select an aggressive target without monitoring the console.

## Live readings

The compact temperature chip in the top bar shows the hottest available CPU/SoC temperature from the PS5 System Monitor payload. It displays a dash when the monitor is not running or readings are unavailable. The dashboard also shows fan duty as a percentage; this is duty cycle, not RPM.

## Safety and scope

The profile payload changes only the automatic controller target and verifies the change. It does not force manual fan duty. The upstream project documents its hardware/firmware validation and limitations in the included `UPSTREAM-README.md`.

Upstream: https://github.com/drakmor/fan_target
