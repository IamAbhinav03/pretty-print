"""Print the byte offset where an AppImage's squashfs payload begins.

The payload starts right after the ELF runtime's section header table.
Reading the offset from the header avoids executing the AppImage, which
fails under amd64 emulation (its ELF padding carries AppImage magic bytes).
"""
import struct
import sys

with open(sys.argv[1], "rb") as f:
    head = f.read(64)

shoff = struct.unpack_from("<Q", head, 0x28)[0]
shentsize, shnum = struct.unpack_from("<HH", head, 0x3A)
print(shoff + shentsize * shnum)
