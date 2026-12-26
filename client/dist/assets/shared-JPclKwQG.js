import{c as l,g as o,cD as g,bd as w,ac as S,ag as j,j as v}from"./index-CcsU0LwT.js";import{j as t}from"./motion-BImuxFYC.js";import{r as a}from"./react-41QlZC1C.js";/**
 * @license lucide-react v0.441.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const E=l("CircleSlash",[["circle",{cx:"12",cy:"12",r:"10",key:"1mglay"}],["line",{x1:"9",x2:"15",y1:"15",y2:"9",key:"1dfufj"}]]);/**
 * @license lucide-react v0.441.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const M=l("PowerOff",[["path",{d:"M18.36 6.64A9 9 0 0 1 20.77 15",key:"dxknvb"}],["path",{d:"M6.16 6.16a9 9 0 1 0 12.68 12.68",key:"1x7qb5"}],["path",{d:"M12 2v4",key:"3427ic"}],["path",{d:"m2 2 20 20",key:"1ooewy"}]]);/**
 * @license lucide-react v0.441.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const A=l("Unplug",[["path",{d:"m19 5 3-3",key:"yk6iyv"}],["path",{d:"m2 22 3-3",key:"19mgm9"}],["path",{d:"M6.3 20.3a2.4 2.4 0 0 0 3.4 0L12 18l-6-6-2.3 2.3a2.4 2.4 0 0 0 0 3.4Z",key:"goz73y"}],["path",{d:"M7.5 13.5 10 11",key:"7xgeeb"}],["path",{d:"M10.5 16.5 13 14",key:"10btkg"}],["path",{d:"m12 6 6 6 2.3-2.3a2.4 2.4 0 0 0 0-3.4l-2.6-2.6a2.4 2.4 0 0 0-3.4 0Z",key:"1snsnr"}]]);/**
 * @license lucide-react v0.441.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const C=l("Wrench",[["path",{d:"M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z",key:"cbrjhi"}]]),I={rooms:()=>o("/xweb/rooms"),match:()=>o("/xweb/rooms/match"),saveMatch:e=>g("/xweb/rooms/match",{rooms:e}),overview:()=>o("/xweb/overview"),device:e=>o(`/xweb/devices/${e}`)},T=5e3,L={alarm:{label:"Alarm",icon:t.jsx(j,{}),tone:"text-danger"},nolink:{label:"ขาดการติดต่อ",icon:t.jsx(A,{}),tone:"text-danger"},maintenance:{label:"ซ่อมบำรุง",icon:t.jsx(C,{}),tone:"text-warning"},off:{label:"ปิดเครื่อง",icon:t.jsx(M,{}),tone:"text-muted"},ok:{label:"ปกติ",icon:t.jsx(S,{}),tone:"text-success"},waiting:{label:"รอค่า",icon:t.jsx(w,{}),tone:"text-muted"},disabled:{label:"ไม่ใช้งาน",icon:t.jsx(E,{}),tone:"text-muted"}},P=["alarm","nolink","maintenance","off","ok","waiting","disabled"],z=[["analog","ค่าที่วัด"],["setpoint","Set point"],["alarm","Alarm"],["status","สถานะ"],["input","Input"],["output","Output"]],K=e=>e===null?"-":new Date(e).toLocaleString("th-TH",{dateStyle:"short",timeStyle:"medium"});function U(e,u){const[h,m]=a.useState(null),[n,c]=a.useState(null),[y,k]=a.useState(0),d=a.useRef(e);return d.current=e,a.useEffect(()=>{m(null),c(null)},[u]),a.useEffect(()=>{let s=!1,x=0,p=!1;const f=async()=>{if(!document.hidden)try{const i=await d.current();s||(m(i),c(null))}catch(i){const{status:r,message:b}=v(i);s||c({status:r,message:b}),p=r===400||r===403}!s&&!p&&(x=window.setTimeout(f,T))};return f(),()=>{s=!0,clearTimeout(x)}},[u,y]),{data:h,error:(n==null?void 0:n.message)??null,status:(n==null?void 0:n.status)??null,reload:a.useCallback(()=>k(s=>s+1),[])}}export{z as K,P as O,L as S,K as c,U as u,I as x};
