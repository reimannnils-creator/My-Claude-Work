[ -f /home/claude/own/kein_cpu_training ] && exit 0
cd /home/claude/own; . ./env.sh; swapon /swapf 2>/dev/null; rm -f pause
pgrep -f wechsel2.py >/dev/null && exit 0
rm -f data/ae256_t.npy; echo "Neustart $(date +%H:%M)" >> wechsel2.log
pkill -9 -f 'train_(fox3?|diff|rs2|rs5|det).py'; rm -f auftraege/*
[ -f fertig_fox3 ] || echo "python3 train_fox3.py 210 && touch fertig_fox3" > auftraege/fox3.sh
[ -f fertig_diff ] || echo "FLAT=.35 TOTAL=380 python3 train_diff.py 240 64 diff && touch fertig_diff" > auftraege/diff2.sh
[ -f fertig_det ] || echo "python3 train_det.py 125 && touch fertig_det" > auftraege/det.sh
[ -f fertig_rs5 ] || echo "python3 train_rs5.py 65 && touch fertig_rs5" > auftraege/rs5.sh
(setsid nohup python3 wechsel2.py 150 > >(cat >> wechsel2.log) 2>&1 &)
