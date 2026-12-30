#!/usr/bin/env bash
# The PureScript kernel with jupyterlab-reactive's protocol, for the end-to-end test: its source at
# 0.1.0 with purescript-kernel.patch (offered upstream), compiled here, and the compiler assets from the
# published 0.1.0 wheel (building those needs the Nix toolchain). Prints the labextension folder.
#   bash test/e2e/purescript-kernel.sh /tmp/purescript
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
dir="$(realpath -m "$1")"
if [ ! -d "$dir/src" ]; then
  git clone -q --depth 1 --branch main https://github.com/mmesch/jupyterlite-purescript-kernel "$dir"
  git -C "$dir" apply "$here/purescript-kernel.patch"
fi
export JUPYTERLAB_CORE_PACKAGE=${JUPYTERLAB_CORE_PACKAGE:-$(python3 -c \
  'import jupyterlab, os; print(os.path.join(os.path.dirname(jupyterlab.__file__), "staging", "package.json"))')}
(cd "$dir" && npm ci --silent && npx tsc && npm run build:labextension > /dev/null)
wheel="$(mktemp -d)"
pip download --no-deps -q -d "$wheel" jupyterlite-purescript-kernel==0.1.0
(cd "$wheel" && unzip -q ./*.whl)
cp -r "$wheel"/*.data/data/share/jupyter/labextensions/jupyterlite-purescript-kernel/static/purs \
  "$dir/jupyterlite_purescript_kernel/labextension/static/"
echo "$dir/jupyterlite_purescript_kernel/labextension"
