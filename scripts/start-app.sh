#!/bin/bash
# Backcountry Cookbook App - Quick Start Script
# Run this to start the app immediately

echo "🏕️  Backcountry Cookbook App - Starting..."
echo ""
echo "📦 Checking dependencies..."
npm list express >/dev/null 2>&1 || npm install

echo ""
echo "🚀 Starting server on http://localhost:3001"
echo "📱 Open your browser and start exploring!"
echo ""
echo "💡 Tips:"
echo "  - Press Ctrl+C to stop the server"
echo "  - First load indexes recipes (50-100ms)"
echo "  - Browse recipes in the 'Recipes' tab"
echo "  - Search for ingredients in the 'Search' tab"
echo ""

npm run app:start
