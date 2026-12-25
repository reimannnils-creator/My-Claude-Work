# Runs the official Kaggle CLI but routes API calls through www.kaggle.com (api.kaggle.com is not reachable here).
import sys
import kagglesdk.kaggle_env as ke
ke._env_to_endpoint[ke.KaggleEnv.PROD] = "https://www.kaggle.com/api"
from kaggle.cli import main
sys.exit(main())
