import type {Point,Primitive} from './primitives';
import {profileTrace} from './frameProfileReference';
import {frameAnchors,seatAxis} from './frameCoordinates';
import {headForward,headPoint,headSection} from './headTube';
type Profile=Extract<Primitive,{kind:'profile'}>;
type XY=[number,number];
const xy=(x:number,y:number):XY=>profileTrace(x,y).slice(0,2) as XY;
// The inner (window-side) face of the downtube sits up to 5 mm further into
// the main window than the first trace, toward its lower end: the Large
// product photo, resized to the Medium, shows a deeper tube there.
const innerShift=(p:Point):Point=>{
  const a=profileTrace(1333,223),b=profileTrace(1047,789),length=Math.hypot(b[0]-a[0],b[1]-a[1]);
  return [p[0]+(b[1]-a[1])/length*5,p[1]-(b[0]-a[0])/length*5,0];
};
// The upper end stays where it was traced, keeping the original joint
// behind the head tube; only the lower part of the face moves.
export const referenceInnerUpper=profileTrace(1333,223);
export const referenceInnerLower=innerShift(profileTrace(1047,789));
export const referenceOuterUpper=profileTrace(1391,309);
export const referenceOuterLower=profileTrace(1110,834);
// Fit the side contours to one registered image. Mechanical anchors remain shared.
export function fitFrameProfile(body:Profile):void {
  body.contour[3]=xy(730,478);
  for(const [index,x,y] of [[8,1391,309],[9,1110,834],[10,1080,879],[13,777,1024],[14,718,1055],[15,676,1040],[16,673,1002],[17,716,892],[20,703,681]])
    body.contour[index!]=xy(x!,y!);
  // The narrow support turns inward before rising into the seat neck.
  body.contour.splice(18,2,xy(735,845),xy(741,804),xy(724,766),xy(716,721));
  // Keep the lower diagonal straight, with the curve confined to the elbow.
  for(const [index,t] of [[11,.4],[12,.77]]) {
    const a=body.contour[10]!,b=body.contour[13]!;body.contour[index!]=[a[0]+(b[0]-a[0])*t!,a[1]+(b[1]-a[1])*t!];
  }
  body.holes[0]=[[786,501],[1274,199],[1337,194],[1333,223],[1047,789],[1018,820],[965,845],[937,845],[876,801],[797,749],[772,692],[739,585],[737,568]].map(([x,y])=>xy(x!,y!));
  body.holes[0]![3]=referenceInnerUpper.slice(0,2) as XY;body.holes[0]![4]=referenceInnerLower.slice(0,2) as XY;
  body.holes[1]=[[797,811],[873,865],[879,879],[820,915],[789,920],[765,905]].map(([x,y])=>xy(x!,y!));
  const seatUp=seatAxis,topA=body.contour[3]!,topB=body.contour[4]!;
  const topLength=Math.hypot(topB[0]-topA[0],topB[1]-topA[1]),topAxis=[(topB[0]-topA[0])/topLength,(topB[1]-topA[1])/topLength];
  const skirt=body.contour[7]!,shoulder=body.contour[8]!,elbow=body.contour[9]!;
  const length=Math.hypot(shoulder[0]-elbow[0],shoulder[1]-elbow[1]);
  const shaft=[(shoulder[0]-elbow[0])/length,(shoulder[1]-elbow[1])/length],n=[shaft[1]!,-shaft[0]!];
  const handle=((skirt[0]-shoulder[0])*n[0]!+(skirt[1]-shoulder[1])*n[1]!)/(headForward[0]*n[0]!+headForward[1]*n[1]!);
  const corner:XY=[skirt[0]-headForward[0]*handle,skirt[1]-headForward[1]*handle],radial=4*headSection.waist/3;
  const roofJoin=headPoint(0,-26),roofLength=Math.hypot(roofJoin[0]-topA[0],roofJoin[1]-topA[1]);
  // Concentrate the axial rise at the head shoulder; retain the long straight roof.
  body.curves=[{edge:3,control1:[roofJoin[0]-(roofJoin[0]-topA[0])*30/roofLength,roofJoin[1]-(roofJoin[1]-topA[1])*30/roofLength],
    control2:roofJoin.slice(0,2) as XY},
    {edge:7,control1:corner,control2:corner},{edge:5,
    control1:headPoint(40,(2*headSection.topRadius+headSection.bottomRadius)/3-radial).slice(0,2) as XY,
    control2:headPoint(80,(headSection.topRadius+2*headSection.bottomRadius)/3-radial).slice(0,2) as XY},
    {edge:2,control1:[body.contour[2]![0]-seatUp[0]!*18,body.contour[2]![1]-seatUp[1]!*18],
      control2:[topA[0]-topAxis[0]!*17,topA[1]-topAxis[1]!*17]},
    {edge:18,control1:xy(742,829),control2:xy(744,819)},
    {edge:19,control1:xy(741,789),control2:xy(729,779)},
    {edge:20,control1:xy(719,750),control2:xy(719,735)},
    {edge:22,control1:[body.contour[22]![0]+seatUp[0]!*85,body.contour[22]![1]+seatUp[1]!*85],
      control2:[body.contour[0]![0]-seatUp[0]!*85,body.contour[0]![1]-seatUp[1]!*85]}];
  // The round collar section and its blend into the top tube scale with the
  // shorter stub (the Large-length stub used 115 mm).
  body.seatSection={...body.seatSection!,length:75};
  body.topSection={...body.topSection!,rear:[...topA,0],front:[...topB,0],innerRear:[...body.holes[0]![0]!,0],innerFront:[...body.holes[0]![1]!,0]};
  // Widths retain the established rounded rectangular sections; centers follow the new outlines.
  const center=(t:number,width:number)=>{
    const a=referenceInnerLower,b=referenceInnerUpper,c=referenceOuterLower,d=referenceOuterUpper;
    return [(a[0]+(b[0]-a[0])*t+c[0]+(d[0]-c[0])*t)/2,(a[1]+(b[1]-a[1])*t+c[1]+(d[1]-c[1])*t)/2,width] as [number,number,number];
  };
  body.spines![2]=[center(1,30),center(.75,32),center(.5,34),center(0,35),[...xy(978,917),35],body.spines![2]!.at(-1)!];
  // The rear cheek tapers into the narrower, forward-leaning stationary support.
  body.spines![0]=[[...xy(632,378),18],[...xy(717,649),22],[...xy(763,770),29],[...xy(717,936),36.5]];
  body.spines![1]=[[topA[0],topA[1],18],[...(xy(966,361)),19],[...(xy(1274,174)),25],body.spines![1]!.at(-1)!];
  refineMediumFrontTriangle(body);
}

// Medium front-triangle corrections, in millimetres. Reference: Santa Cruz's
// MY25 Hightower CC frame product photo (a Large: its head tube, seat tube
// and stack-to-chainstay ratio match the Large chart), resized to the Medium
// chart by moving the head tube back 20 mm and down 9 mm and shortening the
// seat tube 25 mm, with the bottom bracket, pivots and standover point fixed.
function refineMediumFrontTriangle(body:Profile):void {
  const seatUp=seatAxis,seatRight:XY=[seatUp[1],-seatUp[0]],seat=frameAnchors.seat;
  // The shorter Medium collar meets the top tube about 30 mm below its rim.
  body.contour[2]=[seat[0]-seatUp[0]*30+seatRight[0]*19,seat[1]-seatUp[1]*30+seatRight[1]*19];
  // The top tube runs about 11 mm lower along its whole length, then rises
  // straight into the head tube's top face instead of over a raised shoulder.
  // 60 mm ahead of the BB the top sits at 717 mm (the Large photo, same point,
  // reads 2 mm under its own listed standover); Medium standover is 723 mm.
  body.contour[3]=[-150,685];
  body.contour[4]=headPoint(0,-6).slice(0,2) as XY;
  const topA=body.contour[3]!,topB=body.contour[4]!;
  const chord=Math.hypot(topB[0]-topA[0],topB[1]-topA[1]),along:XY=[(topB[0]-topA[0])/chord,(topB[1]-topA[1])/chord];
  // Rear edge of the seat tube: straight along the post axis from the lower
  // support to the collar, about 9 mm further forward than the first trace.
  body.contour[22]=[-171,552.4];
  const rearEdge=body.contour[22]!,collarRear=body.contour[0]!;
  const rearLength=Math.hypot(collarRear[0]-rearEdge[0],collarRear[1]-rearEdge[1])*.4;
  // Front of the seat tube and underside of the top tube (the main window's
  // rear corner): both about 11 mm further into the window.
  body.holes[0]![0]=[-128,659.6];
  // The window's front tip, where the top tube and downtube meet behind the
  // head tube, keeps its first-traced shape.
  body.holes[0]![1]=xy(1274,199);
  body.holes[0]![2]=xy(1337,194);
  body.holes[0]![10]=[-120,546];
  body.holes[0]![11]=[-141.5,616];
  body.holes[0]![12]=[-145,630];
  const curve=(edge:number)=>body.curves!.find(c=>c.edge===edge)!;
  const neck=curve(2);
  neck.control1=[body.contour[2]![0]-seatUp[0]*12,body.contour[2]![1]-seatUp[1]*12];
  neck.control2=[topA[0]-along[0]*12,topA[1]-along[1]*12];
  // A long, nearly straight roof with the last few millimetres of rise at the head.
  const roof=curve(3);
  roof.control1=[topA[0]+.845*150,topA[1]+.535*150];
  roof.control2=[topB[0]-.82*95,topB[1]-.572*95];
  // The underside behind the head tube meets the steering shell level with
  // its lower rim, not 6 mm below it; the first trace hung up to 12 mm below
  // the photo's underside. Keep the rolled corner into the downtube's flat
  // underside, tangent to its straight shaft.
  body.contour[7]=headPoint(121,-26).slice(0,2) as XY;
  const from=body.contour[7]!,to=body.contour[8]!,shaftFrom=body.contour[9]!;
  const shaft:XY=[to[0]-shaftFrom[0],to[1]-shaftFrom[1]],shaftLength=Math.hypot(...shaft);
  const dir:XY=[shaft[0]/shaftLength,shaft[1]/shaftLength];
  const reach=((from[0]-to[0])*headForward[1]-(from[1]-to[1])*headForward[0])/(dir[0]*headForward[1]-dir[1]*headForward[0]);
  const corner:XY=[to[0]+dir[0]*reach,to[1]+dir[1]*reach],scoop=curve(7);
  scoop.control1=[from[0]+(corner[0]-from[0])*.75,from[1]+(corner[1]-from[1])*.75];
  scoop.control2=[to[0]+(corner[0]-to[0])*.75,to[1]+(corner[1]-to[1])*.75];
  const back=curve(22);
  back.control1=[rearEdge[0]+seatUp[0]*rearLength,rearEdge[1]+seatUp[1]*rearLength];
  back.control2=[collarRear[0]-seatUp[0]*rearLength,collarRear[1]-seatUp[1]*rearLength];
  // The round collar section and its blend into the top tube scale with the
  // shorter stub (the Large-length stub used 115 mm).
  body.seatSection={...body.seatSection!,length:75};
  body.topSection={...body.topSection!,rear:[...topA,0],front:[...topB,0],
    innerRear:[...body.holes[0]![0]!,0],innerFront:[...body.holes[0]![1]!,0]};
  // Sculpting spines follow the moved seat tube and the lowered top tube.
  body.spines![0]![0]=[seat[0],seat[1],18];
  // A steadier taper from the round collar into the flat lower cheeks
  // removes the step where the 35 mm cheek faces began.
  body.spines![0]![1]=[-158,573.6,24];
  body.spines![0]![2]=[body.spines![0]![2]![0],body.spines![0]![2]![1],33];
  body.spines![1]=[[topA[0],topA[1],18],[-12.1,752.6,19],[185.1,877,25],body.spines![1]!.at(-1)!];
}
