cd /content/bw
while [ ! -f fertig18.txt ]; do sleep 1; done
rm -f stand/flaechen.pt
BS=512 EMAX=.9995 MLR=.012 ALR=6e-4 python3 -u fl_gpu.py flaechen 0.36 > fl_log.txt 2>&1
