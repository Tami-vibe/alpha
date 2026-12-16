"""Exchange two owned publication directories atomically; fail closed on unsupported hosts."""
import ctypes, os, sys
left, right = map(os.fsencode, sys.argv[1:3])
libc = ctypes.CDLL(None, use_errno=True)
if sys.platform == 'darwin':
    result = libc.renameatx_np(-2, left, -2, right, 2)  # RENAME_SWAP
elif sys.platform.startswith('linux'):
    result = libc.renameat2(-100, left, -100, right, 2)  # RENAME_EXCHANGE
else:
    raise RuntimeError('Atomic directory exchange unavailable; original publication retained')
if result != 0:
    raise OSError(ctypes.get_errno(), 'Atomic directory exchange failed')
