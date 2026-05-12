#!/usr/bin/env bash
# =============================================================================
# Backcountry Cookbook — GIMP Workflow Assistant Installer
# =============================================================================
# Installs the cookbook-assistant plugin into Flatpak GIMP 3.x.
#
# Usage:
#   chmod +x tools/gimp-image-workflow-assistant/install.sh
#   ./tools/gimp-image-workflow-assistant/install.sh
#
# Run from the repository root, or from anywhere — the script resolves its
# own location automatically.
#
# Requirements:
#   - Flatpak GIMP 3.x installed as:  org.gimp.GIMP
#   - This script lives at:  <repo>/tools/gimp-image-workflow-assistant/install.sh
#
# Plugin directory discovery (GIMP 3.2 Flatpak):
#   Inside the Flatpak sandbox, XDG_CONFIG_HOME is bind-mounted from the
#   host's ~/.config/.  GIMP writes its user config to:
#
#       ~/.config/GIMP/<major>.<minor>/
#
#   The version component (e.g. "3.2") is extracted from `gimp --version`
#   so this script stays correct across minor-version upgrades.
#
#   This is NOT ~/.var/app/org.gimp.GIMP/config/GIMP/3.0/  (wrong path
#   used by an earlier version of this script).
# =============================================================================

set -euo pipefail

# ---------------------------------------------------------------------------
# Resolve source paths
# ---------------------------------------------------------------------------
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

ASSISTANT_SRC="${SCRIPT_DIR}/cookbook-assistant/cookbook-assistant.py"

echo "=== Backcountry Cookbook — GIMP Workflow Assistant Installer ==="
echo ""

# ---------------------------------------------------------------------------
# Validate source files
# ---------------------------------------------------------------------------
if [[ ! -f "${ASSISTANT_SRC}" ]]; then
    echo "ERROR: Plugin source not found:"
    echo "  ${ASSISTANT_SRC}"
    exit 1
fi


# ---------------------------------------------------------------------------
# Validate Flatpak GIMP installation
# ---------------------------------------------------------------------------
if ! flatpak info org.gimp.GIMP &>/dev/null; then
    echo "ERROR: Flatpak GIMP (org.gimp.GIMP) is not installed."
    echo ""
    echo "Install it with:"
    echo "  flatpak install flathub org.gimp.GIMP"
    exit 1
fi

# ---------------------------------------------------------------------------
# Detect GIMP version and derive the user config directory
#
# GIMP stores user config at:  ~/.config/GIMP/<major>.<minor>/
# Example: GIMP 3.2.4  →  ~/.config/GIMP/3.2/
#
# Inside the Flatpak sandbox, XDG_CONFIG_HOME is bind-mounted from the
# host's ~/.config/, so the host path ~/.config/GIMP/<ver>/ is exactly
# what GIMP reads when it resolves $XDG_CONFIG_HOME/GIMP/<ver>/.
# ---------------------------------------------------------------------------
GIMP_FULL_VERSION=$(flatpak run org.gimp.GIMP --version 2>/dev/null \
    | grep -oE '[0-9]+\.[0-9]+\.[0-9]+' | head -1 || echo "")

if [[ -z "${GIMP_FULL_VERSION}" ]]; then
    echo "ERROR: Could not determine GIMP version."
    echo "  Run:  flatpak run org.gimp.GIMP --version"
    exit 1
fi

GIMP_MAJOR=$(echo "${GIMP_FULL_VERSION}" | cut -d. -f1)
GIMP_MINOR=$(echo "${GIMP_FULL_VERSION}" | cut -d. -f2)
GIMP_CONFIG_VERSION="${GIMP_MAJOR}.${GIMP_MINOR}"

echo "Detected GIMP version : ${GIMP_FULL_VERSION}"
echo "Config directory key  : ${GIMP_CONFIG_VERSION}"

if [[ "${GIMP_MAJOR}" != "3" ]]; then
    echo ""
    echo "WARNING: This plugin targets GIMP 3.x.  Detected major version ${GIMP_MAJOR}."
    echo "  Proceed with caution."
fi

# ---------------------------------------------------------------------------
# Build install paths
# ---------------------------------------------------------------------------
GIMP_PLUGIN_DIR="${HOME}/.config/GIMP/${GIMP_CONFIG_VERSION}/plug-ins"

ASSISTANT_TARGET="${GIMP_PLUGIN_DIR}/cookbook-assistant"

echo "Plugin directory      : ${GIMP_PLUGIN_DIR}"
echo ""

# ---------------------------------------------------------------------------
# Remove stale installation from the wrong path (old installer used 3.0)
# ---------------------------------------------------------------------------
OLD_PLUGIN_DIR="${HOME}/.var/app/org.gimp.GIMP/config/GIMP/3.0/plug-ins"
if [[ -d "${OLD_PLUGIN_DIR}" ]]; then
    echo "Removing stale plugins from old path (GIMP/3.0):"
    echo "  ${OLD_PLUGIN_DIR}"
    rm -rf "${OLD_PLUGIN_DIR}/cookbook-assistant" 2>/dev/null || true
    echo ""
fi

# Remove any previously installed hello-cookbook from the correct path.
if [[ -d "${GIMP_PLUGIN_DIR}/hello-cookbook" ]]; then
    echo "Removing obsolete hello-cookbook test plugin."
    rm -rf "${GIMP_PLUGIN_DIR}/hello-cookbook"
fi

# ---------------------------------------------------------------------------
# Create review source folder if it does not exist
# ---------------------------------------------------------------------------
REVIEW_SOURCE="${REPO_ROOT}/assets/images-review-source"
if [[ ! -d "${REVIEW_SOURCE}" ]]; then
    echo "Creating review source folder: ${REVIEW_SOURCE}"
    mkdir -p "${REVIEW_SOURCE}"
fi

# ---------------------------------------------------------------------------
# Install cookbook-assistant plugin
# ---------------------------------------------------------------------------
echo "Installing cookbook-assistant → ${ASSISTANT_TARGET}"
mkdir -p "${ASSISTANT_TARGET}"
cp "${ASSISTANT_SRC}" "${ASSISTANT_TARGET}/cookbook-assistant.py"
chmod +x "${ASSISTANT_TARGET}/cookbook-assistant.py"
echo "  OK"

# ---------------------------------------------------------------------------
# Delete pluginrc to force GIMP to re-query all plugins on next launch.
# Without this, GIMP may skip discovery for newly added plugins whose
# timestamps it has never seen.
# ---------------------------------------------------------------------------
PLUGINRC="${HOME}/.config/GIMP/${GIMP_CONFIG_VERSION}/pluginrc"
if [[ -f "${PLUGINRC}" ]]; then
    echo "Deleting pluginrc to force plugin re-discovery on next GIMP launch."
    rm "${PLUGINRC}"
    echo "  Deleted: ${PLUGINRC}"
else
    echo "No pluginrc found (GIMP will build one on next launch)."
fi
echo ""

# ---------------------------------------------------------------------------
# Set COOKBOOK_REPO environment override via Flatpak override
# ---------------------------------------------------------------------------
flatpak override --user --env=COOKBOOK_REPO="${REPO_ROOT}" org.gimp.GIMP
echo "Set COOKBOOK_REPO=${REPO_ROOT} via Flatpak override."
echo ""

# ---------------------------------------------------------------------------
# Done
# ---------------------------------------------------------------------------
echo "=== Installation complete ==="
echo ""
echo "VERIFICATION STEPS:"
echo ""
echo "  1. Clear the previous log (if any):"
echo "       rm -f /tmp/cookbook-gimp-plugin.log"
echo ""
echo "  2. Start Flatpak GIMP:"
echo "       flatpak run org.gimp.GIMP"
echo ""
echo "  3. After GIMP opens, check the startup log:"
echo "       cat /tmp/cookbook-gimp-plugin.log"
echo "     Expected lines:"
echo "       [cookbook-assistant] EXECUTED"
echo "       [cookbook-assistant] GI imports OK"
echo "       [cookbook-assistant] do_query_procedures() called"
echo "       [cookbook-assistant] do_create_procedure('cookbook-workflow-assistant') called"
echo ""
echo "  4. Open the assistant:"
echo "       Filters → Backcountry Cookbook → Cookbook Workflow Assistant…"
echo ""
echo "  5. Add PNG images to review:"
echo "       ${REVIEW_SOURCE}"
echo ""
echo "To uninstall:"
echo "  rm -rf '${ASSISTANT_TARGET}'"
echo "  flatpak override --user --unset-env=COOKBOOK_REPO org.gimp.GIMP"
