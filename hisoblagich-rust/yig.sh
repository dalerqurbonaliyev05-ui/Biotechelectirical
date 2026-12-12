#!/bin/sh
# Rust yadroni WASM ga yig'adi va saytga nusxalaydi (sayt build'siz deploy qilinadi — natija commit qilinadi).
#   rustup target add wasm32-unknown-unknown   (bir marta)
set -e
cd "$(dirname "$0")"
cargo test --quiet
cargo build --release --target wasm32-unknown-unknown --quiet
cp target/wasm32-unknown-unknown/release/hisoblagich_dvigatel.wasm ../hisoblagich/engine/dvigatel.wasm
ls -l ../hisoblagich/engine/dvigatel.wasm
