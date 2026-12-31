cd /home/claude/own; . ./env.sh
date; python3 merkmale.py f oi/cls_vf.npy oi/ix_vf.npy
date; python3 vorlagen.py
date; (python3 flach4.py 0 2 & python3 flach4.py 1 2; wait); python3 flach_merge.py
date; python3 zuord4.py
date; python3 cpu4_lat.py 130000
date; python3 cpu4.py 4
