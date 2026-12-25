"""python run.py <script> [args]   runs a script of this folder in this folder and prints its peak memory"""
import sys,os,resource,atexit,runpy
os.chdir(os.path.dirname(os.path.abspath(__file__))); os.makedirs('w/s',exist_ok=True); os.makedirs('w/out',exist_ok=True)
sys.argv=sys.argv[1:]; atexit.register(lambda:print('PEAK GB',round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1e6,2),flush=True))
sys.path.insert(0,os.getcwd()); runpy.run_path(sys.argv[0],run_name='__main__')
