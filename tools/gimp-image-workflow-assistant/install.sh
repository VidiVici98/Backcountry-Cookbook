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
# =============================================================================

set -euo pipefail

# ---------------------------------------------------------------------------
# Resolve paths
# ---------------------------------------------------------------------------
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
PLUGIN_SRC="${SCRIPT_DIR}/cookbook-assistant"
PLUGIN_FILE="${PLUGIN_SRC}/cookbook-assistant.py"

# Flatpak GIMP 3.x plugin directory
GIMP_PLUGIN_DIR="${HOME}/.var/app/org.gimp.GIMP/config/GIMP/3.0/plug-ins"
INSTALL_TARGET="${GIMP_PLUGIN_DIR}/cookbook-assistant"

# ---------------------------------------------------------------------------
# Validation
# ---------------------------------------------------------------------------
echo "=== Backcountry Cookbook — GIMP Workflow Assistant Installer ==="
echo ""

if [[ ! -f "${PLUGIN_FILE}" ]]; then
    echo "ERROR: Plugin source not found at:"
    echo "  ${PLUGIN_FILE}"
    echo ""
    echo "Ensure you are running this script from the repository root or that"
    echo "the repository is intact."
    exit 1
fi

if [[ ! -d "${HOME}/.var/app/org.gimp.GIMP" ]]; then
    echo "ERROR: Flatpak GIMP (org.gimp.GIMP) does not appear to be installed."
    echo ""
    echo "Install it with:"
    echo "  flatpak install flathub org.gimp.GIMP"
    exit 1
fi

# Verify GIMP version is 3.x
GIMP_VERSION=$(flatpak run org.gimp.GIMP --version 2>/dev/null | grep -oE '[0-9]+\.[0-9]+' | head -1 || echo "unknown")
GIMP_MAJOR=$(echo "${GIMP_VERSION}" | cut -d. -f1)
if [[ "${GIMP_MAJOR}" != "3" ]]; then
    echo "WARNING: GIMP version detected as ${GIMP_VERSION}."
    echo "  This plugin targets GIMP 3.x.  Proceed with caution."
    echo ""
fi

# ---------------------------------------------------------------------------
# Create the review source folder if it does not exist
# ---------------------------------------------------------------------------
REVIEW_SOURCE="${REPO_ROOT}/assets/images-review-source"
if [[ ! -d "${REVIEW_SOURCE}" ]]; then
    echo "Creating review source folder: ${REVIEW_SOURCE}"
    mkdir -p "${REVIEW_SOURCE}"
fi

# ---------------------------------------------------------------------------
# Install plugin
# ---------------------------------------------------------------------------
echo "Installing plugin to:"
echo "  ${INSTALL_TARGET}"
echo ""

mkdir -p "${INSTALL_TARGET}"

# Copy plugin file
cp "${PLUGIN_FILE}" "${INSTALL_TARGET}/cookbook-assistant.py"

# GIMP requires the plugin file to be executable
chmod +x "${INSTALL_TARGET}/cookbook-assistant.py"

# ---------------------------------------------------------------------------
# Set COOKBOOK_REPO environment override via Flatpak override (optional)
# ---------------------------------------------------------------------------
# This makes the plugin find the repo even if installed outside the repo tree.
# Uncomment the line below if GIMP cannot auto-detect the repository:
#
#   flatpak override --user --env=COOKBOOK_REPO="${REPO_ROOT}" org.gimp.GIMP
#
# The install script sets it automatically:
flatpak override --user --env=COOKBOOK_REPO="${REPO_ROOT}" org.gimp.GIMP

echo "Set COOKBOOK_REPO=${REPO_ROOT} via Flatpak override."
echo ""

# ---------------------------------------------------------------------------
# Done
# ---------------------------------------------------------------------------
echo "=== Installation complete ==="
echo ""
echo "Next steps:"
echo "  1. Start (or restart) Flatpak GIMP:"
echo "       flatpak run org.gimp.GIMP"
echo ""
echo "  2. Open the assistant from the GIMP menu:"
echo "       Filters → Backcountry Cookbook → Cookbook Workflow Assistant…"
echo ""
echo "  3. Add PNG images to review:"
echo "       ${REVIEW_SOURCE}"
echo ""
echo "  4. Click the menu item — the assistant will open the first image"
echo "     automatically and display the workflow step panel."
echo ""
echo "To uninstall:"
echo "  rm -rf ${INSTALL_TARGET}"
echo "  flatpak override --user --unset-env=COOKBOOK_REPO org.gimp.GIMP"
