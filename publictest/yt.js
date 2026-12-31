window.YT={Player:class{constructor(el,o){this.o=o;this.st=-1;this.t=0;this.id=o.videoId||"";el=document.getElementById(el);const d=document.createElement("div");d.style="height:100%;background:#000";el.replaceWith(d);this.d=d;this.i=setInterval(()=>{if(this.st===1){this.t+=.1}this.playerInfo={currentTime:this.t}},100);setTimeout(()=>o.events.onReady?.({target:this}),50)}
set(s){this.st=s;setTimeout(()=>this.o.events.onStateChange?.({data:s}),10)}
mute(){}unMute(){}destroy(){clearInterval(this.i);this.d.remove()}
playVideo(){this.set(1)}pauseVideo(){this.set(2)}seekTo(t){this.t=t}
loadVideoById(v){this.id=v.videoId||v;this.t=v.startSeconds||0;this.set(1)}cueVideoById(v){this.id=v;this.set(5)}cuePlaylist(){}
getPlayerState(){return this.st}getCurrentTime(){return this.t}getPlaylist(){return []}getVideoData(){return{video_id:this.id,title:""}}}};
window.onYouTubeIframeAPIReady?.();
