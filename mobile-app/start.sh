#!/bin/bash
# Quick Start Script for Backcountry Cookbook Mobile App

set -e

echo "🏕️  Backcountry Cookbook Mobile App - Quick Start"
echo "=================================================="
echo ""

# Check Node.js
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js 14+ first."
    exit 1
fi

echo "✅ Node.js found: $(node --version)"
echo ""

# Install dependencies if needed
if [ ! -d "node_modules" ]; then
    echo "📦 Installing dependencies..."
    npm install
fi

echo ""
echo "🚀 Starting Mobile App Server..."
echo ""
echo "   The app will be available at: http://localhost:3001"
echo ""
echo "📱 Features:"
echo "   • Browse the cookbook by sections"
echo "   • View all recipes with detailed information"
echo "   • Full-text search across recipes and content"
echo "   • Basic meal planner tool"
echo "   • Save favorite recipes"
echo ""
echo "💡 Tips:"
echo "   • Open the app in a browser to start exploring"
echo "   • Press Ctrl+C to stop the server"
echo "   • Check the console for API logs"
echo ""
echo "📖 Documentation: See mobile-app/APP_README.md"
echo ""
echo "=================================================="
echo ""

# Start the server
npm run mobile:start
