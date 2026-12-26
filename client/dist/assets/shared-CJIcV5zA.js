import{c as r,g as o,cE as k,bd as y,ac as S,ag as j,j as E}from"./index-BRvqd7Up.js";import{j as t}from"./motion-BImuxFYC.js";import{r as a}from"./react-41QlZC1C.js";import{U as v}from"./unplug-DRk5mjZ2.js";/**
 * @license lucide-react v0.441.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const A=r("CircleSlash",[["circle",{cx:"12",cy:"12",r:"10",key:"1mglay"}],["line",{x1:"9",x2:"15",y1:"15",y2:"9",key:"1dfufj"}]]);/**
 * @license lucide-react v0.441.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const C=r("PowerOff",[["path",{d:"M18.36 6.64A9 9 0 0 1 20.77 15",key:"dxknvb"}],["path",{d:"M6.16 6.16a9 9 0 1 0 12.68 12.68",key:"1x7qb5"}],["path",{d:"M12 2v4",key:"3427ic"}],["path",{d:"m2 2 20 20",key:"1ooewy"}]]);/**
 * @license lucide-react v0.441.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const M=r("Wrench",[["path",{d:"M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z",key:"cbrjhi"}]]),P={rooms:()=>o("/xweb/rooms"),match:()=>o("/xweb/rooms/match"),saveMatch:e=>k("/xweb/rooms/match",{rooms:e}),overview:()=>o("/xweb/overview"),device:e=>o(`/xweb/devices/${e}`)},T=5e3,K={alarm:{label:"Alarm",icon:t.jsx(j,{}),tone:"text-danger"},nolink:{label:"ขาดการติดต่อ",icon:t.jsx(v,{}),tone:"text-danger"},maintenance:{label:"ซ่อมบำรุง",icon:t.jsx(M,{}),tone:"text-warning"},off:{label:"ปิดเครื่อง",icon:t.jsx(C,{}),tone:"text-muted"},ok:{label:"ปกติ",icon:t.jsx(S,{}),tone:"text-success"},waiting:{label:"รอค่า",icon:t.jsx(y,{}),tone:"text-muted"},disabled:{label:"ไม่ใช้งาน",icon:t.jsx(A,{}),tone:"text-muted"}},L=["alarm","nolink","maintenance","off","ok","waiting","disabled"],U=[["analog","ค่าที่วัด"],["setpoint","Set point"],["alarm","Alarm"],["status","สถานะ"],["input","Input"],["output","Output"]],W=e=>e===null?"-":new Date(e).toLocaleString("th-TH",{dateStyle:"short",timeStyle:"medium"});function q(e,u){const[b,m]=a.useState(null),[n,l]=a.useState(null),[h,w]=a.useState(0),d=a.useRef(e);return d.current=e,a.useEffect(()=>{m(null),l(null)},[u]),a.useEffect(()=>{let s=!1,x=0,f=!1;const p=async()=>{if(!document.hidden)try{const c=await d.current();s||(m(c),l(null))}catch(c){const{status:i,message:g}=E(c);s||l({status:i,message:g}),f=i===400||i===403}!s&&!f&&(x=window.setTimeout(p,T))};return p(),()=>{s=!0,clearTimeout(x)}},[u,h]),{data:b,error:(n==null?void 0:n.message)??null,status:(n==null?void 0:n.status)??null,reload:a.useCallback(()=>w(s=>s+1),[])}}export{U as K,L as O,K as S,W as c,q as u,P as x};
