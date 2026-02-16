#!/bin/sh
set -eo pipefail

# Build the frontend (Vite + pnpm) inside the `map` directory
pushd map
npm install --global corepack@latest
corepack enable pnpm
pnpm install
pnpm build
popd

# Build the Hugo site into `public/`
if command -v hugo >/dev/null 2>&1; then
  echo "Building Hugo site..."
  # Use --minify for a smaller output; remove if you need non-minified output for debugging
  hugo --minify
else
  echo "Error: 'hugo' not found in PATH. Please install Hugo (extended) and try again." >&2
  exit 1
fi

echo "Build complete."
echo " - Frontend built from 'map/'"
echo " - Hugo output available in 'public/'"
echo ""
echo "Next steps:"
echo " - Deploy 'public/' to your static host, or package/serve it with Cloudflare (Pages or Workers) depending on your chosen deployment method."
