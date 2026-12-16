// This small React adapter is inserted by build-motion.mjs into the prebuilt app.
// Constructor aliases refer to Three/GSAP already bundled there; nothing is downloaded.
function AlphaParticleMorphStudy(){
  const ref=SignalReact.useRef(null);
  SignalReact.useEffect(()=>window.AlphaParticleMorph?.mount(ref.current,{
    three:{Renderer:ap,Scene:zc,Camera:ma,Geometry:St,Attribute:Lt,Material:Ha,Points:Pu},
    gsap:rt,ScrollTrigger:Bt,get lenis(){return ij()}
  },window.AlphaParticleMorphConfig),[]);
  return Bu.jsx('section',{ref,id:'particle-morph',className:'particle-morph','aria-labelledby':'particle-morph-title'});
}
