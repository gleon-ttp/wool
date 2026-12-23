#!/bin/sh
# Da lanciare prima di ogni pubblicazione: mette la stessa versione (?v=…) su tutti i file JS e CSS.
# GitHub Pages li fa tenere in memoria ai browser per 10 minuti: con un indirizzo nuovo si vede subito la versione nuova.
set -e
cd "$(dirname "$0")"
files="index.html js/*.js"
sed -i -E "s/\.(js|css)\?v=[0-9a-f]+(['\"])/.\1\2/g; s/(name=\"versione\" content=\")[^\"]*/\1/" $files
v=$(cat index.html js/*.js css/*.css vendor/three/three.js | sha256sum | cut -c1-8)
sed -i -E "s/\.(js|css)(['\"])/.\1?v=$v\2/g; s/(name=\"versione\" content=\")[^\"]*/\1$v/" $files
printf '%s' "$v" > versione.txt
echo "versione $v"
