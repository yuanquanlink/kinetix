import { Canvas, Text, View } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { useEffect, useRef, useState } from 'react'
import type { AvatarParameters } from '../lib/body-report'

type GL = WebGLRenderingContext
type RenderState = { gl: GL; program: WebGLProgram; vertexCount: number; rotation: number; draw: () => void }

const vertexShader = `attribute vec3 aPosition; uniform mat4 uMvp; varying float vLight; void main(){ vec3 n=normalize(aPosition); vLight=.45+.55*max(dot(n,normalize(vec3(-.4,.8,1.))),0.); gl_Position=uMvp*vec4(aPosition,1.); }`
const fragmentShader = `precision mediump float; uniform vec3 uColor; varying float vLight; void main(){ gl_FragColor=vec4(uColor*vLight,1.); }`

function multiply(a: number[], b: number[]) {
  const out = new Array(16).fill(0)
  for (let row=0; row<4; row++) for (let col=0; col<4; col++) for (let k=0; k<4; k++) out[col*4+row] += a[k*4+row]*b[col*4+k]
  return out
}
function perspective(fov: number, aspect: number, near: number, far: number) { const f=1/Math.tan(fov/2), nf=1/(near-far); return [f/aspect,0,0,0,0,f,0,0,0,0,(far+near)*nf,-1,0,0,2*far*near*nf,0] }
function transform(x:number,y:number,z:number,sx:number,sy:number,sz:number,rotation:number) { const c=Math.cos(rotation),s=Math.sin(rotation); return [c*sx,0,-s*sx,0,0,sy,0,0,s*sz,0,c*sz,0,c*x+s*z,y,-s*x+c*z,1] }
function translateView(z:number) { return [1,0,0,0,0,1,0,0,0,0,1,0,0,0,z,1] }
function shader(gl:GL,type:number,source:string){ const item=gl.createShader(type)!; gl.shaderSource(item,source); gl.compileShader(item); return item }

export default function BodyAvatar3D({ parameters }: { parameters: AvatarParameters }) {
  const state = useRef<RenderState | null>(null)
  const touchX = useRef(0)
  const [available, setAvailable] = useState(true)

  useEffect(() => {
    Taro.nextTick(() => {
      const initialize = (items: any[]) => {
      const item = items?.[0] as any
      const canvas = item?.node || (typeof document !== 'undefined' ? document.getElementById('kinetix-avatar') : null)
      const gl = canvas?.getContext?.('webgl') as GL | null
      if (!gl) { setAvailable(false); return }
      const rect = canvas?.getBoundingClientRect?.()
      const width = item?.width || rect?.width
      const height = item?.height || rect?.height
      if (!width || !height) { setAvailable(false); return }
      const dpr = Taro.getWindowInfo?.().pixelRatio || 2
      canvas.width = width * dpr; canvas.height = height * dpr; gl.viewport(0,0,canvas.width,canvas.height)
      const program=gl.createProgram()!; gl.attachShader(program,shader(gl,gl.VERTEX_SHADER,vertexShader)); gl.attachShader(program,shader(gl,gl.FRAGMENT_SHADER,fragmentShader)); gl.linkProgram(program); gl.useProgram(program)
      const vertices:number[]=[]; const indices:number[]=[]; const lat=14,lon=18
      for(let y=0;y<=lat;y++){const v=y/lat,p=v*Math.PI;for(let x=0;x<=lon;x++){const u=x/lon,t=u*Math.PI*2;vertices.push(Math.sin(p)*Math.cos(t),Math.cos(p),Math.sin(p)*Math.sin(t))}}
      for(let y=0;y<lat;y++)for(let x=0;x<lon;x++){const a=y*(lon+1)+x,b=a+lon+1;indices.push(a,b,a+1,b,b+1,a+1)}
      const vb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW)
      const ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW)
      const position=gl.getAttribLocation(program,'aPosition');gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,3,gl.FLOAT,false,0,0)
      gl.enable(gl.DEPTH_TEST);gl.enable(gl.CULL_FACE)
      const mvpLoc=gl.getUniformLocation(program,'uMvp'),colorLoc=gl.getUniformLocation(program,'uColor')
      const drawPart=(part:number[],color:number[],rotation:number)=>{const projection=perspective(Math.PI/4,canvas.width/canvas.height,.1,100);const view=translateView(-5);const model=transform(part[0],part[1],part[2],part[3],part[4],part[5],rotation);gl.uniformMatrix4fv(mvpLoc,false,new Float32Array(multiply(projection,multiply(view,model))));gl.uniform3fv(colorLoc,new Float32Array(color));gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0)}
      const renderState:RenderState={gl,program,vertexCount:indices.length,rotation:0,draw:()=>{gl.clearColor(.03,.04,.035,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);const r=renderState.rotation,skin=[.56,.61,.53],signal=[.60,.78,.16];const sh=parameters.shoulder_scale,wa=parameters.waist_scale,hi=parameters.hip_scale,leg=parameters.leg_scale;drawPart([0,1.56,0,.25,.30,.25],skin,r);drawPart([0,.84,0,.58*sh,.72,.30],signal,r);drawPart([0,.12,0,.48*hi,.35,.32],signal,r);drawPart([-.31*hi,-.73,0,.19,.82*leg,.20],skin,r);drawPart([.31*hi,-.73,0,.19,.82*leg,.20],skin,r);drawPart([-.73*sh,.65,0,.14,.68,.15],skin,r);drawPart([.73*sh,.65,0,.14,.68,.15],skin,r)}}
      state.current=renderState;renderState.draw()
      }
      if (process.env.TARO_ENV === 'h5') initialize([])
      else Taro.createSelectorQuery().select('#kinetix-avatar').fields({ node: true, size: true }).exec(initialize)
    })
  }, [parameters])

  return <View className='avatar-stage'><Canvas id='kinetix-avatar' type='webgl' className='avatar-canvas' onTouchStart={(event:any)=>{touchX.current=event.touches?.[0]?.clientX||0}} onTouchMove={(event:any)=>{const next=event.touches?.[0]?.clientX||touchX.current;if(state.current){state.current.rotation+=(next-touchX.current)*.012;state.current.draw()}touchX.current=next}} />{!available && <View className='avatar-fallback'><View className='fallback-head' /><View className='fallback-torso' style={{ width: `${38 * parameters.shoulder_scale}%` }} /><View className='fallback-hip' style={{ width: `${34 * parameters.hip_scale}%` }} /><View className='fallback-legs' style={{ height: `${31 * parameters.leg_scale}%` }}><View /><View /></View></View>}{available ? <Text className='avatar-hint'>左右拖动旋转 · 模型只表达比例</Text> : <Text className='avatar-hint'>已切换为兼容比例视图</Text>}</View>
}
