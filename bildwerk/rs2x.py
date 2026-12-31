from dtest import *
rs=RS();rs.load_state_dict(torch.load('rs_0944.pt')['m']);rs.eval();ra=RS();ra.load_state_dict(torch.load('rs_alt.pt')['m']);ra.eval()
def x2(net,a,sg=0.):
    S=a.shape[0];x=torch.from_numpy(up(a,2*S)/127.5-1).permute(2,0,1)[None].float();c=torch.zeros(1,8,S//2,S//2);c[:,:3]=torch.from_numpy(cv2.resize(a,(S//2,S//2),interpolation=cv2.INTER_AREA)/127.5-1).permute(2,0,1);c[:,5]=torch.randn(S//2,S//2);c[:,7]=1
    with torch.no_grad():return ((rs if net==1 else ra)(x,c)[0].clamp(-1,1)*127.5+127.5).byte().permute(1,2,0).numpy()
if __name__=='__main__':cv2.imwrite('/tmp/r2.png',np.vstack([np.hstack([up(a[i],512),x2(0,a[i]),x2(1,a[i])]) for i in(1,2)])[...,::-1])
