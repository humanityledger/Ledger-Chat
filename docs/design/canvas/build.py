"""Regenerates every board of the «Ledger Chat: 300 diseños» canvas into ./boards (or $DESIGN_OUT)."""
import os, runpy, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, 'gen'))
os.chdir(os.path.join(HERE, 'gen'))
ORDER = ['batch1', 'batch2', 'batch3', 'batchA', 'batchB', 'batchC', 'batchD', 'batchE', 'batchF', 'batchG', 'batchH',
         'batchMotion', 'batchW', 's1', 's2', 's3', 's4', 'batchCat']
for m in ORDER:
    runpy.run_path(m + '.py', run_name='__main__')
print('ok')
