#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir "$1"
cp .nojekyll LICENSE index.html site.css engine.mjs audit.mjs examples.mjs amsterdam.json app.mjs worker.mjs report.mjs io.mjs "$1/"
