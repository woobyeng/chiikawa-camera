'use strict';
async function loadCharacter3D() {
  const surface = document.createElement('canvas');
  surface.width = surface.height = 640;
  const gl = surface.getContext('webgl2', {alpha:true, antialias:true, premultipliedAlpha:true});
  if (!gl) throw Error('WebGL2');
  const vertex = `attribute vec3 position, normal;
    attribute vec2 uv;
    attribute vec4 weights;
    attribute float lastWeight;
    uniform mat4 bones[5];
    uniform vec2 rotation;
    varying vec2 texcoord;
    varying float light;
    void main() {
      mat4 skin=bones[0]*weights.x+bones[1]*weights.y+bones[2]*weights.z+bones[3]*weights.w+bones[4]*lastWeight;
      vec3 p=(skin*vec4(position,1.)).xyz;
      vec3 n=normalize(mat3(skin)*normal);
      float c=rotation.x,s=rotation.y;
      vec3 turned=vec3(c*p.x+s*p.z,p.y-.125,-s*p.x+c*p.z);
      n=vec3(c*n.x+s*n.z,n.y,-s*n.x+c*n.z);
      gl_Position=vec4(turned.xy*7.3,-turned.z*3.,1.);
      texcoord=uv;
      light=.80+.18*max(dot(n,normalize(vec3(-.4,.7,1.))),0.);
    }`;
  const fragment = `precision mediump float;
    uniform sampler2D paint;
    varying vec2 texcoord;
    varying float light;
    void main(){gl_FragColor=vec4(texture2D(paint,texcoord).rgb*light,1.);}`;
  const program=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  async function fetchAsset(name){const response=await fetch(name);if(!response.ok)throw Error(name);return response}
  const [descriptions,binary]=await Promise.all([
    fetchAsset('character.json').then(r=>r.json()),fetchAsset('character.bin').then(r=>r.arrayBuffer())
  ]);
  const parts=[];
  for(const part of descriptions){
    const vao=gl.createVertexArray();gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(binary,...part.data),gl.STATIC_DRAW);
    let offset=0;
    for(const [name,count] of [['position',3],['normal',3],['uv',2],['weights',4],['lastWeight',1]]){
      const id=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(id);
      gl.vertexAttribPointer(id,count,gl.FLOAT,false,52,offset);offset+=count*4;
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(binary,...part.indices),gl.STATIC_DRAW);
    const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
    if(part.texture){
      const pic=new Image();pic.src=part.texture;await pic.decode();
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,pic);
    }else{
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,1,1,0,gl.RGB,gl.UNSIGNED_BYTE,new Uint8Array([254,254,255]));
    }
    for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    parts.push({vao,texture,count:part.indices[1],matrices:new Float32Array(binary,...part.mats)});
  }
  gl.enable(gl.DEPTH_TEST);gl.clearColor(0,0,0,0);
  const rot=gl.getUniformLocation(program,'rotation'), bones=gl.getUniformLocation(program,'bones[0]');
  return (degrees,frame)=>{
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const angle=degrees*Math.PI/180;gl.uniform2f(rot,Math.cos(angle),Math.sin(angle));
    for(const part of parts){
      gl.bindVertexArray(part.vao);gl.bindTexture(gl.TEXTURE_2D,part.texture);
      gl.uniformMatrix4fv(bones,false,part.matrices.subarray(frame*80,(frame+1)*80));
      gl.drawElements(gl.TRIANGLES,part.count,gl.UNSIGNED_INT,0);
    }
    return surface;
  };
}
