#!/bin/bash

# Load environment variables from .env file if it exists
if [ -f .env ]; then
  export $(cat .env | grep -v '^#' | xargs)
fi

# Check if GEMINI_API_KEY is set
if [ -z "$GEMINI_API_KEY" ]; then
  echo "Error: GEMINI_API_KEY is not set"
  echo "Please create a .env file with: GEMINI_API_KEY=your_api_key_here"
  exit 1
fi

cd "/home/shimizu/AIBB/AGIHackathon/miniハッカソン"
npm run start
