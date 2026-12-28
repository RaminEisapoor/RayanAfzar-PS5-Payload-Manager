# RAYAN AFZAR — nanoDNS for PS5

This integration packages the upstream [drakmor/nanoDNS](https://github.com/drakmor/nanoDNS) payload for the PS5 SDK used by this project. nanoDNS remains a separate payload process; it is not linked into the Payload Manager daemon.

## Build and package

Run the **Build RAYAN AFZAR nanoDNS** GitHub Actions workflow. It builds the upstream source against the same PS5 SDK container as the manager and publishes an artifact named `RAYAN-AFZAR-nanoDNS-PS5`. The package contains:

- `nanodns.elf` — PS5 DNS proxy payload
- `UPSTREAM-README.md` — upstream configuration and behavior documentation
- `LICENSE` — upstream GPL-3.0 license

The workflow builds the current upstream default branch. Check the upstream release notes for firmware compatibility before deploying it.

## Runtime behavior

nanoDNS listens on local DNS port 53. Its configuration and log are stored on the console at:

- `/data/nanodns/nanodns.ini`
- `/data/nanodns/nanodns.log`

It supports ordered upstream resolvers, IPv4/IPv6 listeners, wildcard domain overrides, exception masks, query logging, quiet mode, and a configurable timeout. The default upstream configuration and domain rules are documented in the upstream README.

## Important deployment limitation

This first packaging step does **not** change the PS5's network DNS settings and does not automatically start, stop, or supervise nanoDNS. Do not set the console's DNS to `127.0.0.1` unless the payload is running and listening on port 53; otherwise DNS resolution can fail. The manager-side control panel and safe lifecycle/config/log API must be added before describing these operations as integrated controls.

DNS overrides can interrupt PSN sign-in, downloads, game services, and system updates. Review the active override and exception lists before use. DNS filtering is not a complete network firewall and does not block direct-IP connections or every encrypted DNS path.

## License and attribution

nanoDNS is Copyright (c) Drakmor and is distributed under GPL-3.0. Its source and license remain with the upstream project. This repository's packaging workflow fetches upstream source at build time rather than copying or silently modifying it.
