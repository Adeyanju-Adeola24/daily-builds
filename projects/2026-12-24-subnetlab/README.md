# subnetlab

An IPv4 subnet calculator and splitter that runs entirely in your browser. Type any IPv4 address in CIDR notation and see the network, broadcast, subnet mask, wildcard mask, usable host range and host count immediately — plus a bit-level binary view and a subnet splitter.

Built for network students, sysadmins, developers and anyone debugging a firewall rule or VLAN without reaching for a calculator. No build step, no dependencies, no network requests — it works offline from a saved file.

**Live:** https://adeyanju-adeola24.github.io/daily-builds/projects/2026-12-24-subnetlab/index.html

## What it does

- **CIDR conversion** — enter an address like `192.168.1.10/24` (a host address works; the network is derived) and get:
  - network address and broadcast address
  - subnet mask and wildcard mask
  - first and last usable host addresses
  - usable host count and total address count
  - address class and scope (private RFC 1918, loopback, link-local, CGNAT/shared, multicast, documentation, public, …)
- **Dotted masks accepted** — `192.168.1.1/255.255.255.0` works too; non-contiguous masks are rejected with the exact reason.
- **Special prefixes handled correctly** — `/31` uses both addresses (RFC 3021 point-to-point links) and `/32` is a single host route. `/0` shows all 4,294,967,296 addresses with 2 reserved.
- **Binary view** — IP address, mask, network and broadcast written as 32 octet-grouped bits, with network bits and host bits colour-coded and counted. For example `192.168.1.10/24` shows 24 network bits and 8 host bits, and the last octet `00001010` is highlighted as host bits.
- **Live validation** — mistakes are named precisely:
  - `300.1.1.1/24` → `Octet 1 is 300 — must be 0–255.`
  - `10.256.1.1/24` → `Octet 2 is 256 — must be 0–255.`
  - `192.168.abc.1/24` → `Octet 3 ("abc") is not a number — use 0–255.`
  - `192.168.1.1/33` → `Prefix /33 is out of range — use 0–32.`
  - `192.168.1.1/255.255.0.255` → `Subnet mask 255.255.0.255 is not contiguous — use a mask like 255.255.255.0 or a /prefix.`
  - `192.168.1.1` → `Add a prefix length after a slash, like 192.168.1.0/24.`
- **Subnet splitter**
  - *By number of subnets*: 2 up to 256 equal subnets (choices that would need a prefix longer than `/32` are disabled).
  - *By new prefix length*: e.g. `192.168.1.0/24` into `/26` gives four `/26` subnets, each with 64 addresses and 62 usable hosts.
  - Lists every subnet's CIDR, usable host range, broadcast address and usable host count. Large splits are capped at the first 256 rows with a clear note (the summary still shows the full count).
- **Copy buttons everywhere** — copy the CIDR, a full network summary, any individual fact, a single subnet CIDR from the table, or all listed subnet CIDRs at once.
- **Presets** — seven starting networks, including `10.0.0.0/8`, `172.16.5.9/20`, `203.0.113.7/30` and point-to-point `/31` and `/32` examples.
- **Remembers only your last inputs** — the last CIDR, split method, count and prefix are stored in `localStorage` under `subnetlab:v1`. Nothing is sent anywhere.

## Run it

Open `index.html` directly in a browser, or serve the folder:

```bash
cd projects/2026-12-24-subnetlab
python3 -m http.server 8141
# open http://127.0.0.1:8141/index.html
```

Works from `file://` and from GitHub Pages.

## Files

```
index.html   page markup + comment header
style.css    dark responsive theme (320px and up)
script.js    IPv4 parsing/validation, binary view, splitter, clipboard, persistence
meta.json    gallery metadata
README.md    this file
```

## Tests

Verified with a 457-check Playwright suite before shipping: parsing and arithmetic for `/0`–`/32` including `/31` and `/32`, dotted masks, non-contiguous mask rejection, 27 malformed-input cases, live DOM validation, binary bit counts and labels, every split mode and prefix error, row contents, 256-row truncation notice, clipboard contents and status messages, `localStorage` restore / corrupt-storage recovery, zero console errors, zero external requests, no horizontal overflow at 320/360/390/768/1024/1280px, and a clean boot from `file://`.

## Notes

- `/31` follows RFC 3021: both addresses are usable.
- `/32` has one usable address and no broadcast.
- Usable host count for prefixes `/0`–`/30` is `2^(32−prefix) − 2`.

Built as the daily build for 2026-12-24.
