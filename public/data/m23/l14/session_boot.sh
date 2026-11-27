#!/bin/sh
set -eu
mount --make-rprivate /
r=$1
mount -t tmpfs -o size=96m,nosuid,nodev tmpfs "$r"
mkdir -p "$r/usr/bin" "$r/usr/lib" "$r/lib/x86_64-linux-gnu" "$r/lib64" "$r/tmp"
cp /usr/bin/python3.12 /usr/bin/setpriv "$r/usr/bin/"
cp -R /usr/lib/python3.12 "$r/usr/lib/"
for f in libm.so.6 libz.so.1 libexpat.so.1 libc.so.6 libcap-ng.so.0 libffi.so.8 libseccomp.so.2; do cp -L "/lib/x86_64-linux-gnu/$f" "$r/lib/x86_64-linux-gnu/$f"; done
cp -L /lib64/ld-linux-x86-64.so.2 "$r/lib64/"
cp "$(dirname "$0")/session_worker.py" "$r/worker.py"
chroot "$r" /usr/bin/setpriv --bounding-set=-all --inh-caps=-all --ambient-caps=-all --no-new-privs /usr/bin/python3.12 -I -u /worker.py
