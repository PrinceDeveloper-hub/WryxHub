# WryxOS Native Bootloader — Design Notes

## Status

**Not implemented. Not planned as part of the in-app WryxOS Dev Zone.**

The WryxOS Boot Manager inside WryxHub is an **application-level boot manager**.
It runs inside the browser (React + WebAssembly) and prepares the WryxOS
environment: it probes browser capabilities, instantiates the KERNEXT core,
mounts WryxFS storage, restores a snapshot, registers and starts services,
loads the application registry and hands control to the desktop shell.

It does **not**:

- run before Windows,
- replace or modify the Windows Boot Manager, EFI System Partition, boot
  sectors, partitions, or firmware settings,
- install a kernel or drivers,
- provide a virtual machine monitor (the in-browser desktop is not a VM).

Nothing in WryxOS writes to firmware, EFI variables, disk partitions or the
Windows boot configuration. Linux distributions (Ubuntu, Kali, …) are reached
through the optional WryxBridge companion and WSL; they are never listed as
boot entries of the WryxOS boot menu.

## What a real native WryxOS would require

If WryxOS were ever built as a bootable operating system, the following
components would be required and none of them exist in this repository:

1. **Bootloader** — a UEFI application (x86_64/arm64) that loads the kernel
   from a dedicated WryxOS partition or image, verifies its signature and
   passes boot configuration (boot mode, kernel command line, recovery flag).
   Secure Boot support would require a signed shim/loader and enrolled keys.
2. **Kernel** — a native kernel with process scheduling, virtual memory,
   drivers (storage, input, display, network, USB), and system call ABI. The
   current `kernext-core` is a WebAssembly module with a C ABI for the shell
   and filesystem; it is not a native kernel.
3. **Userspace init** — a PID 1 equivalent that mounts filesystems, starts
   services and launches the desktop session. The browser `BootManager` is the
   equivalent of this init for the in-browser environment.
4. **Graphics stack** — framebuffer/DRM or a Wayland compositor. WryxWM is a
   React window manager rendered in the browser DOM, not a display server.
5. **Filesystem driver** — a kernel driver for the WryxFS on-disk format.
   WryxFS today is the in-memory KERNEXT filesystem persisted as JSON
   snapshots to local folders, OPFS or IndexedDB.
6. **Installer and image builder** — tooling to produce a bootable disk image
   and install it onto user-selected hardware (with explicit user consent and
   backup/rollback), plus a recovery partition strategy.
7. **Driver and hardware support** — a long-tail effort covering real machines
   and virtual machines (QEMU/KVM, Hyper-V, VirtualBox).
8. **Boot modes** — Normal, Safe Mode, Recovery, Developer Mode and Linux
   Integration Mode would need native equivalents (minimal driver set,
   recovery shell, verbose logging, WSL/hypervisor hand-off).

## Relationship to the existing boot manager

The in-app boot manager (`src/devzone/wryxos/system/boot.ts`) already defines
the stage contract that a native bootloader would mirror:

`power_on → boot_initializing → environment_check → mode_selected →
core_initializing → filesystem_initializing → service_initializing →
application_initializing → desktop_loading → ready` (plus `boot_failed` and
`recovery`).

Its persisted preferences (`src/devzone/wryxos/system/bootPreferences.ts`)
and six-entry menu (Start WryxOS, Safe Mode, Recovery, Developer Mode, Linux
Integration Mode, Advanced Options) are the authoritative boot UX for the
in-app environment.

## Safety guarantees

- No code path in this repository modifies Windows EFI/boot sectors,
  partitions, boot configuration data (`bcdedit`), or firmware settings.
- The WryxBridge companion only starts allowlisted Windows applications and
  WSL shells that the user has installed and paired with; it never touches
  boot configuration.
- Any future native boot work must be an explicit, separate project with
  user-consented installation media and must not be presented as available in
  the Dev Zone until it actually exists.
