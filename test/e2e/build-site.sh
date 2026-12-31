#!/usr/bin/env bash
# A JupyterLite site with this extension, kernels given as labextension folders or wheels, and the test
# notebooks: bash test/e2e/build-site.sh OUT KERNEL...
#   bash test/e2e/build-site.sh /tmp/site ../quiri/packages/jupyterlite/jupyterlite_quiri_kernel/labextension \
#     ../quiri/packages/jupyter/quiri_kernel/labextension
# Needs python with jupyterlab 4.6 and jupyterlite-core 0.8; build the extension first (npm run build).
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; root="$(cd "$here/../.." && pwd)"
out="$(realpath -m "$1")"; shift
work="$(mktemp -d)"
exts="\"$root/jupyterlab_reactive/labextension\""
for k in "$@"; do exts="$exts, \"$(realpath "$k")\""; done
python3 "$here/notebooks.py" "$work/content"
cat > "$work/jupyter-lite.json" <<JSON
{ "jupyter-lite-schema-version": 0, "jupyter-config-data": { "exposeAppInBrowser": true } }
JSON
# XEUS_ENV=environment.yml: also xeus-python (jupyterlite-xeus), with the Python analyser next to the
# notebooks so that `%load_ext jupyterlab_reactive` imports it from there
xeus=""
if [ -n "${XEUS_ENV:-}" ]; then
  xeus=", \"XeusAddon\": { \"environment_file\": \"$(realpath "$XEUS_ENV")\" }"
  mkdir -p "$work/content/jupyterlab_reactive"
  cp "$root/jupyterlab_reactive/__init__.py" "$root/jupyterlab_reactive/analyser.py" "$work/content/jupyterlab_reactive/"
fi
cat > "$work/jupyter_lite_config.json" <<JSON
{ "LiteBuildConfig": { "apps": ["lab"], "contents": ["$work/content"], "output_dir": "$out",
  "no_sourcemaps": true, "federated_extensions": [$exts] }$xeus }
JSON
rm -rf "$out"
(cd "$work" && jupyter lite build > build.log 2>&1) || { grep -inE "error|exception|traceback|failed|not found|conflict" "$work/build.log" | tail -40; tail -60 "$work/build.log"; exit 1; }
if [ -n "${XEUS_ENV:-}" ]; then grep -iE "xeus|xpython|environment|empack" "$work/build.log" | tail -20; fi
echo "built $out"
