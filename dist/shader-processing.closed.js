let c=(a,b)=>{console.error(a,b)},d=(a,b,c,d)=>{q.lastIndex=b;return a.slice(0,b|0)+d+a.slice(c|0)},e=(a,b,c)=>{a=a.replace(G,"$1");a=a.split(H).map(a=>a.trimEnd()).join(`
`);let e=new Map,f=new Map,h=l(a,e,f,b,!!c.stripDefines);if(h==null)return null;a=h;let m=new Map;e.forEach((a,b)=>{if(Number.isInteger(parseFloat(a))&&!a.includes("."))m.set(b,a)});a=a.replace(G,"$1");a=j(a,f);a=g(a,c);a=k(a);a=i(a,m);return a},f=a=>parseInt(a.charAt(a.length-1),10),g=function(a,b){if(b.stripUnusedColorAttachments){let b=new Map,c=a.match(E);if(c!=null)c.forEach(a=>{let c=parseInt(a.charAt(a.length-1),10);b.set(c,(b.get(c)??0)+1)});let d=!1;b.forEach(a=>{if(a==1)d=!0});if(d){let c=a.split(`
`),d=[];for(let a=0;a<c.length;++a){let g=c[a],e=g.match(E);if(e!=null){let a=f(e[0]);if(a>0&&b.get(a)===1)continue}d.push(g)}a=d.join(`
`)}}return a},i=function(a,b){if(a!==null)b.forEach((b,c)=>{a=a.replace(new RegExp("\\["+c+"\\]","g"),"["+b+"]")});return a},j=function(a,b){if(a!==null&&b.size>0){let c=a.split(`
`);b.forEach((a,b)=>{let d=new RegExp(b,"g");for(let b=0;b<c.length;++b)if(!c[b].includes("#"))c[b]=c[b].replace(d,a)});a=c.join(`
`)}return a},k=function(a){if(a!==null)a=a.split(H).map(a=>a.trim()==""?"":a).join(`
`).replace(I,`

`);return a},l=(a,b,e,f,g)=>{let j=a,h=[],i=!1;while(!0){let k=q.exec(a);if(k==null||i)break;let l=k[1],n=+k.index;if(l=="define"){r.lastIndex=n;let c=r.exec(a);i=i||c==null;let f=c[1];w.lastIndex=+c.index;let j=w.exec(f)[0],k=f.slice(j.length).trim();if(k=="")k="true";let l=m(h),o=g;if(l){if(j.startsWith("{")&&j.endsWith("}")){o=!0;e.set(j,k)}else b.set(j,k);if(o)a=d(a,+c.index-1,r.lastIndex,"")}if(!o)q.lastIndex=+c.index+c[0].length}else if(l=="undef"){t.lastIndex=n;let c=t.exec(a),e=c[1].trim();if(m(h)){b.delete(e);if(g)a=d(a,+c.index-1,t.lastIndex,"")}!g&&(q.lastIndex=+c.index+c[0].length)}else if(l=="extension"){s.lastIndex=n;let c=s.exec(a);i=i||c==null;if(c!=null){let a=c[1];if(m(h))b.set(a,"true")}q.lastIndex=+c.index+c[0].length}else if(l=="ifdef"||l=="ifndef"||l=="if"){u.lastIndex=n;let c=u.exec(a),e=p(c[2],b);i=i||!!e.error;let f=!!e.result;if(l=="ifndef")f=!f;h.push({anyKeep:f,keep:f,start:n,end:u.lastIndex});q.lastIndex=+c.index+c[0].length}else if(l=="endif"||l=="else"||l=="elif"){v.lastIndex=n;let d=v.exec(a);if(h.length==0){c("Shader preprocessing encountered \"#"+d[1]+"\" without a preceding #if #ifdef #ifndef while preprocessing "+J+` on line:
 `+a.slice(n|0,n+100|0)+"...",{source:j});i=!0;continue}let e=h.pop(),f=!!e.keep,g=!!e.anyKeep,k=+e.start,l=f?a.slice(e.end|0,n|0):"";a=a.slice(0,k|0)+l+a.slice(v.lastIndex|0);q.lastIndex=k+l.length;let m=d[1];if(m=="else"||m=="elif"){let a=!1;if(!g)if(m=="else")a=!f;else{let c=p(d[2],b);a=!!c.result;i=i||!!c.error}h.push({anyKeep:g||a,keep:a,start:q.lastIndex,end:q.lastIndex})}}else if(l=="include"){C.lastIndex=n;let e=C.exec(a);i=i||e==null;if(e==null){i=!0;continue}let g=e[1].trim(),k=e[2]!==void 0?e[2].trim():null;if(m(h)){let h=f?f.get(g):void 0;if(h!==void 0){let f=h.replace(G,"$1");if(k!=null){let d=parseFloat(b.get(k));if(Number.isInteger(d)){let a="";for(let b=0;b<d;++b)a+=f.replace(D,b+"");f=a}else{c("Include Count identifier \""+k+"\" not resolved while preprocessing "+J+` on line:
 `+a.slice(n|0,n+100|0)+"...",{originalSource:j,source:a});i=!0}}a=d(a,+e.index-1,C.lastIndex,f)}else{c("Include \""+g+"\" not resolved while preprocessing "+J,{originalSource:j,source:a});i=!0}}}}if(h.length>0){console.error("Shader preprocessing reached the end of the file without encountering the necessary #endif to close a preceding #if, #ifdef, or #ifndef block. "+J);i=!0}if(i){c("Failed to preprocess shader: ",{source:j});return null}return a},m=function(a){for(let b=0;b<a.length;++b)if(!a[b].keep)return!1;return!0},n=function(a,b){let c=!1;a=a.trim();if(a=="true")return{result:!0,error:c};if(a=="false")return{result:!1,error:c};if(F.test(a))return{result:parseFloat(a)!=0,error:c};let d=x.exec(a);if(d!=null){let a=d[1]==="!",e=b.has(d[2].trim());return{result:a?!e:e,error:c}}let e=A.exec(a);if(e!=null){let a=e[1].trim(),d=e[3].trim(),f=b.get(a),g=b.get(d),h=f!=null?f+"":a,i=g!=null?g+"":d,j=e[2].trim(),k=!1;if(j=="==")k=h==i;else if(j=="!=")k=h!=i;else if(j=="<")k=h<i;else if(j=="<=")k=h<=i;else if(j==">")k=h>i;else if(j==">=")k=h>=i;else c=!0;return{result:k,error:c}}return{result:b.has(a),error:c}},p=function(a,b){let c=B.exec(a)==null,d=a,e=!1;if(a.replace(y,"").indexOf("(")!=-1){let c=(function(a,b){let c=!1,d=a.trim();while(d.startsWith("(")&&d.endsWith(")")){let a=0,b=!0;for(let c=0;c<d.length-1;++c){let e=d.charAt(c);if(e=="(")++a;else if(e==")"){--a;if(a==0){b=!1;break}}}if(b)d=d.slice(1,-1).trim();else break}while(!0){let a=!1,e=0,f=0,g=-1,h=-1,i=0;for(let b=0;b<d.length;++b){let c=d.charAt(b);if(c=="("){if(z.test(d.slice(0,b)))++i;else if(i==0){++e;if(e>f){f=e;g=b}a=!0}}else if(c==")")if(i>0)--i;else if(e>0){if(e==f&&g!=-1)h=b;--e}}if(!a||g==-1||h==-1)break;let j=p(d.slice(g+1|0,h|0),b);c=c||!!j.error;d=d.slice(0,g|0)+(j.result?"true":"false")+d.slice(h+1|0)}return{expression:d,error:c}})(a,b);d=c.expression;e=!!c.error}if(e)return{result:!1,error:!0};let f=d.split("||");for(let a=0;a<f.length;++a){let d=f[a].split("&&"),e=!0;for(let a=0;a<d.length;++a){let c=n(d[a].trim(),b);if(!c.result||c.error){e=!1;break}}if(e)return{result:!0,error:!c}}return{result:!1,error:!c}},L=a=>a>=0&&a<T.length?T[a]:null,Sa=(a,b,c)=>{a.line=b;let d=b.replace(Ea," ").trim().split(Fa);if(d.length<2)c.failed=!0;else{a.name=d[0];a.type=d.slice(1).join(" ");if(a.type.includes("array<")){let b=a.type.match(Ga);b==null;if(b!=null){a.type=b[1].trim();a.arraySize=+b[2];if(a.arraySize!=a.arraySize)c.failed=!0}}}},Ta=(a,b,c)=>{a.line=b;let d=!1,e=b.match(Ha);if(e!=null){a.name=e[1];a.type=e[2];a.textureFormat=e[3]??null;a.isTexture=!0;d=!0;let g=a.type,h=a.textureFormat,i=Oa[g],c=g.includes("multisampled"),f=0;if(g.includes("_depth_"))f=2;else if(g=="texture_external")f=1;else if(h==="u32")f=4;else if(h==="i32")f=3;else if(h==="uff"||c)f=1;a.textureDimension=typeof i=="string"?i:"";a.sampleType=f;a.multisampled=c}let f=b.match(Ia);if(f!=null){a.isStorageTexture=!0;a.name=f[1];a.textureType=f[2];a.format=f[3];a.access=f[4];d=!0}let g=b.match(Ja);if(g!=null){a.isStorageBuffer=!0;a.accessMode=g[1]??null??"none";a.name=g[2];a.type=g[3];d=!0}let h=b.match(Ka);if(h!=null){a.name=h[1];a.isExternalTexture=!0;if(g==null)g.a();d=!0}let i=b.match(La);if(i!=null){a.name=i[1];a.samplerType=i[2];a.isSampler=!0;d=!0}if(!d)c.failed=!0},Ua=(a,b)=>{let e=Object.keys(a);for(let c=0;c<e.length;++c){let d=e[c];if(d!="line"&&a[d]!==b[d])return!1}return!0},ca=(a,b)=>{let c=[];for(let d=0;d<a.length;++d){let e,f;c.push((e=a[d],f={line:"",name:"",type:"",isTexture:!1,isSampler:!1,isStorageTexture:!1,isStorageBuffer:!1,isExternalTexture:!1,multisampled:!1,textureFormat:null,textureDimension:null,sampleType:null,textureType:null,format:null,access:null,accessMode:null,samplerType:null},Ta(f,e,b),f))}return c},da=(a,b,c)=>{let f,g,i;if(c){let c;return b==2?"texture_depth_multisampled_2d":(c=(i=b,i==0||i==1?"f32":i==4?"u32":i==3?"i32":""),"texture_multisampled_2d<"+c+">")}let d=a.replace(/-/,"_"),e=b==2,j;return e?"texture_depth_"+d:(f="texture_"+d+"<",g=(j=b,j==0||j==1?"f32":j==4?"u32":j==3?"i32":""),f+g+">")},ea=(a,b,c,d,e)=>{let f=[],g=[];for(let e=0;e<a.length;++e){let h=a[e].split(",");if(h[4]=="1"&&!d.supportsPrimitiveIndex)continue;h[5]=="1"&&g.length==0&&g.push(h);if(new RegExp("\\b(?:"+h[3]+"|"+c+"\\."+h[0]+")\\b").test(b))f.push(h)}if(f.length==0&&!e)f=g;let h="",i="",j="";for(let a=0;a<f.length;++a){let b=f[a];h+="    @builtin("+b[2]+") "+b[0]+" : "+b[1]+`,
`;i+="    var<private> "+b[3]+": "+b[1]+`;
`;j+="    "+b[3]+" = input."+b[0]+`;
`}return[h,i,j]},fa=function(a,b,c,d){return a.substring(0,b)+d+a.substring(c)},ga=function(a){let b=[],c=[],d=[],e=[],f=`@@@
`,g=null;while(!0){g=xa.exec(a);if(g==null)break;let e=g[1],h=g.index|0;ya.lastIndex=h;let i=ya.exec(a);if(e=="attribute")b.push(i[2]);else if(e=="varying")c.push(i[2]);else if(e=="uniform")d.push(i[2]);a=fa(a,h,ya.lastIndex|0,f);xa.lastIndex=h+f.length|0;f=""}while(!0){g=za.exec(a);if(g==null)break;e.push(g[0]);let b=g.index|0;a=fa(a,b,za.lastIndex|0,f);za.lastIndex=b+f.length|0;f=""}if(f!=""){let b=a.match(/^(?:\s*(?:enable|requires)\s+\w+\s*;)*/),c=b!=null?b[0]:"";a=c+`
`+f+a.slice(c.length)}return{src:a,attributes:b,varyings:c,uniforms:d,resources:e}},ia=function(a,b){for(let c=0;c<b.length;++c){let d=b[c],e=d.ubName??"null";a=a.replace(new RegExp("\\buniform."+d.name+"\\b","g"),e+"."+d.name)}return a},ma=a=>P[a]+"",na=(a,b)=>"@group("+a+") @binding("+b+") var",oa=(a,b,c,d)=>{let e="struct struct_ub_"+d+` {
`,f=a.uniforms;for(let a=0;a<f.length;++a){let b=f[a],c=L(b.type);c===void 0,b.type;if(b.count>0){let f=Qa[c],d=typeof f=="string"?f:c;e+="    "+b.shortName+": array<"+d+", "+b.count+`>,
`}else e+="    "+b.shortName+": "+c+`,
`}return e+`};
`+na(b,c)+"<uniform> ub_"+d+" : struct_ub_"+d+`;

`},pa=function(a,b){let c="",d=a.textureFormats;for(let a=0;a<d.length;++a){let e=d[a];c+=na(b,e.slot)+" "+e.name+": "+da(e.textureDimension,e.sampleType,e.multisampled)+`;
`;if(e.hasSampler){let a=e.sampleType==2?"sampler_comparison":"sampler";c+=na(b,e.slot+1|0)+" "+e.samplerName+": "+a+`;
`}}let e=a.storageBufferFormats;for(let a=0;a<e.length;++a){let d=e[a],f=d.readOnly?"read":"read_write";c+=na(b,d.slot)+"<storage, "+f+"> "+d.name+" : "+d.format+`;
`}let f=a.storageTextureFormats;for(let a=0;a<f.length;++a){let d=f[a],e=d.textureDimension=="2d-array"?"texture_storage_2d_array":"texture_storage_2d",g=d.read?d.write?"read_write":"read":"write";c+=na(b,d.slot)+" "+d.name+": "+e+"<"+W[d.format]+", "+g+`>;
`}return c},qa=(a,b,c,d,e,f)=>{let g="",h="",i="";for(let d=0;d<a.length;++d){let e=a[d],f=e.match(Aa);f==null;if(f!=null){let a=f[1],j=f[2],k=d;if(c)b.set(a,k);else k=b.get(a)??k;g+="    @location("+k+") "+e+`,
`;if(!c){h+="    var<private> "+a+": "+j+`;
`;i+="    "+a+" = input."+a+`;
`}}}if(c){g+=`    @builtin(position) position : vec4f,
`;return`
                struct VertexOutput {
                    `+g+`
                };
            `}let k=ea(Ma,e,f,d,g.length>0);return`
            struct FragmentInput {
                `+g+k[0]+`
            };

            `+k[1]+`
            `+h+`

            // function to copy inputs (varyings) to private global variables`+`
            fn _pcCopyInputs(input: FragmentInput) {
                `+i+`
                `+k[2]+`
            }
        `},ta=(a,b,c)=>{if(!c)return a;let e=c.dataType;return e==6||e==7||c.normalize||c.asInt?a:(function(a,b){let c=b?"i":"u";return a=="f32"?c+"32":a=="vec2f"||a=="vec2<f32>"?"vec2"+c:a=="vec3f"||a=="vec3<f32>"?"vec3"+c:a=="vec4f"||a=="vec4<f32>"?"vec4"+c:null})(a,e==0||e==2||e==4)??a},va=function(a,b){let d,c=a.match(Ba);return c==null||c[2]==null?a:(d=(c.index|0)+c[0].length|0,a.slice(0,d)+`
    _pcCopyInputs(`+c[2]+");"+a.slice(d))},wa=a=>{let b=a.match(Ba);return b!=null&&b[2]!=null?b[2]:""},runImpl=function(a,b,c){let d=new Map,e=ga(b.vshader),f=ga(b.fshader),g=new Map,x=b.processingOptions,h=((a,b,c,d,e,f,g,h)=>{let i="",j="",k="";for(let e=0;e<a.length;++e){let f=a[e],g=f.replace(Ea," ").trim().split(Fa),l=g[0],h=g[1],m=h;if(b.hasOwnProperty(l)){let a=b[l],g=R[a],n=typeof g=="number"?g|0:0;c.set(n,l);h=ta(h,l,d.getVertexElement(a));i+="    @location("+n+") "+l+": "+h+`,
`;j+="    var<private> "+f+`;
`;k+="    "+l+" = "+m+"(input."+l+`);
`}else{}}let m=ea(Na,g,h,f,i.length>0);return`
            struct VertexInput {
                `+i+`
                `+m[0]+`
            };

            `+j+`
            `+m[1]+`

            fn _pcCopyInputs(input: VertexInput) {
                `+k+`
                `+m[2]+`
            }
        `})(e.attributes,b.attributes,g,x,c,a,e.src,wa(e.src)),i=qa(e.varyings,d,!0,a,"",""),j=qa(f.varyings,d,!1,a,f.src,wa(f.src)),k=e.uniforms.concat(f.uniforms),m=new Set,n=[];for(let a=0;a<k.length;++a){let b=k[a];if(!m.has(b)){m.add(b);n.push(b)}}let o=((a,b)=>{let c=[];for(let d=0;d<a.length;++d){let e,f;c.push((e=a[d],f={line:"",name:"",type:"",ubName:null,arraySize:0},Sa(f,e,b),f))}return c})(n,c),p=(function(a,b,c,d){let e=[];for(let a=0;a<b.length;++a){let d=b[a];if(!c.hasUniform(d.name)){d.ubName="ub_mesh_ub";let a=V.get(d.type)??null;e.push(new Kb[0](d.name,a,d.arraySize))}else d.ubName="ub_view"}if(e.length==0)e.push(new Kb[0]("_unused_float_uniform",2,0));let f=new Kb[1](a,e),g="",h=c.uniformFormats;for(let a=0;a<h.length;++a){let b=h[a]??null;if(b)g+=oa(b,a,0,ma(a))}g+=oa(f,2,0,ma(2));return{code:g,meshUniformBufferFormat:f}})(a,o,x,c);e.src=ia(e.src,o);f.src=ia(f.src,o);let r=((a,b,c,d,e,f)=>{let g=(function(a,b,c){let d=[];for(let c=0;c<a.length;++c){let e=a[c];if(e.isTexture){let f=c+1<a.length?a[c+1]:null,h=f!=null&&f.isSampler&&!e.multisampled,g=h&&f?f.name:null;d.push(new Kb[2](e.name,b,e.textureDimension??"",e.sampleType??0,h,g,e.multisampled));if(h)++c}if(e.isStorageBuffer){let a=new Kb[5](e.name,b,e.accessMode!=="read_write");a.format=e.type;d.push(a)}if(e.isStorageTexture){let i,j,k,a=e.textureType==="texture_storage_2d_array"?"2d-array":"2d",f=e.format,c=f!=null?Pa.get(f)??null:null,g=e.access==="write"||e.access==="read_write",h=e.access==="read"||e.access==="read_write";d.push(new ((i=Kb[6],j=e.name,k=c,i))(j,k,a,g,h))}}return d})(b,e,d),h=new Kb[3](a,g),i="";if(c){let b=c.bindGroupFormats;if(b!=null){for(let a=0;a<b.length;++a){let c=b[a]??null;c!=null&&(i+=pa(c,a))}}}i+=pa(h,f);return{code:i,meshBindGroupFormat:h}})(a,(function(a,b,c){let d=ca(a,c),e=ca(b,c);for(let a=0;a<e.length;++a){let b=e[a],f=null;for(let a=0;a<d.length;++a){let c=d[a];if(c.name==b.name){f=c;break}}if(f){if(!Ua(f,b))c.failed=!0}else d.push(b)}return d})(e.resources,f.resources,c),x,c,3,1),s=((a,b,c)=>{let d=`struct FragmentOutput {
`;if(c)d+=`    @location(0) @blend_src(0) color : pcOutType0,
    @location(0) @blend_src(1) colorSecondary : pcOutType0,
`;else{for(let c=0;c<b;++c){let b=c>0?"color"+c:"color";if(a.search(new RegExp("\\."+b+"\\s*="))!=-1)d+="    @location("+c+") "+b+" : pcOutType"+c+`,
`}}if(a.search(Ca)!=-1)d+=`    @builtin(frag_depth) fragDepth : f32,
`;if(a.search(Da)!=-1)d+=`    @builtin(sample_mask) sampleMask : u32,
`;return d+`};
`})(f.src,a.maxColorAttachments,b.useDualSourceBlending);e.src=va(e.src,c);f.src=va(f.src,c);let t=p.code,u=r.code;return{vshader:e.src.replace("@@@",h+`
`+i+`
`+t+`
`+u+`
`)+"",fshader:f.src.replace("@@@",j+`
`+s+`
`+t+`
`+u+`
`)+"",attributes:g,meshUniformBufferFormat:p.meshUniformBufferFormat,meshBindGroupFormat:r.meshBindGroupFormat}},Wa=a=>a.includes("3D")?"3d":a.includes("Cube")?"cube":a.includes("Array")?"2d-array":"2d",Xa=function(a,b){let f={line:a},c=a.trim().split(kb),d=c[0];if(d=="highp"||d=="mediump"||d=="lowp")f.precision=c.shift();f.type=c.shift();if(a.includes("[")){let a=c.join(" "),d=jb.exec(a);f.name=d[1];let e=+d[2];f.arraySize=e;if(e!=e)b.failed=!0}else{f.name=c.shift();f.arraySize=0}let e=f.type;f.isSampler=e.includes("sampler");f.isSignedInt=e.includes("isampler");f.isUnsignedInt=e.includes("usampler");return f},$a=function(a,b,c,d){return a.substring(0,b)+d+a.substring(c)},_a=function(a,b=!1){let c=[],d=[],e=[],f=[],g=`@@@
`;while(!0){let h=hb.exec(a);if(h==null)break;let i=h[1];if(b&&i!="uniform")continue;let j=h.index|0;ib.lastIndex=j;let l=ib.exec(a)[2];if(i=="attribute")c.push(l);else if(i=="varying")d.push(l);else if(i=="out")e.push(l);else if(i=="uniform")f.push(l);a=$a(a,j,ib.lastIndex|0,g);hb.lastIndex=j+g.length|0;g=""}return{src:a,attributes:c,varyings:d,outs:e,uniforms:f}},ab=function(a,b,c){let e="layout(set = "+b+", binding = "+c+", std140) uniform ub_"+P[b]+` {
`,f=a.uniforms;for(let a=0;a<f.length;++a){let b=f[a];e+="    "+S[b.type]+" "+b.shortName+(b.count!=0?"["+b.count+"]":"")+`;
`}return e+`};
`},bb=function(a,b){let c="",d=a.textureFormats;for(let a=0;a<d.length;++a){let e=d[a],j=e.textureDimension,f=j=="2d"?"texture2D":j=="cube"?"textureCube":j=="3d"?"texture3D":j=="2d-array"?"texture2DArray":"undefined",k=f=="texture2DArray",g=e.sampleType==4?"u":e.sampleType==3?"i":"";f=g+f;let h=k?"_texture":"",i="layout(set = "+b+", binding = ";c+=i+e.slot+") uniform "+f+" "+e.name+h+`;
`;if(e.hasSampler)c+=i+(e.slot+1|0)+") uniform sampler "+e.name+`_sampler;
`;if(k)c+="#define "+e.name+" "+g+"sampler2DArray("+e.name+h+", "+e.name+`_sampler)
`}return c},db=function(a,b,c){let d="",e=c?"out":"in";for(let f=0;f<a.length;++f){let g=a[f].replace(kb," ").trim().split(" "),h=g.slice(0,-1).join(" "),j=g[g.length-1],i=f;if(c)b.set(j,f);else i=b.get(j);d+="layout(location = "+i+") "+e+" "+h+" "+j+`;
`}return d},fb=function(a){let b=parseInt(a.slice(-1),10);return b==b?b:1},run=function(a,b,c){let d=new Map,e=_a(b.vshader,!1),f=_a(b.fshader,!1),g=new Map,h=(function(a,b,c,d){let e="";for(let f=0;f<a.length;++f){let g=a[f].replace(kb," ").trim().split(" "),h=g[0],i=g[1];if(b.hasOwnProperty(i)){let a=b[i],j=R[a];c.set(j,i);let f=null,g=d.getVertexElement(a);if(g){let a=g.dataType;if(a!=6&&a!=7&&!g.normalize&&!g.asInt){let b=fb(h),c="_private_"+i;f="vec"+b+" "+i+" = vec"+b+"("+c+`);
`;i=c;let d=a==0||a==2||a==4;h=b==1?d?"int":"uint":(d?"ivec":"uvec")+b}}e+="layout(location = "+j+") in "+h+" "+i+`;
`;if(f!=null)e+=f}}return e})(e.attributes,b.attributes,g,b.processingOptions),i=db(e.varyings,d,!0),j=db(f.varyings,d,!1),k=(function(a){let b="";for(let c=0;c<a.length;++c)b+="layout(location = "+c+") out "+a[c]+`;
`;return b})(f.outs),l=e.uniforms.concat(f.uniforms),m=new Set,n=[];for(let a=0;a<l.length;++a){let b=l[a];if(!m.has(b)){m.add(b);n.push(b)}}let p=(function(a,b,c,d){let e=[],f=[];for(let a=0;a<b.length;++a){let c=b[a];if(c.isSampler)e.push(c);else f.push(c)}let g=[];for(let a=0;a<f.length;++a){let b=f[a];if(!c.hasUniform(b.name)){let a=S.indexOf(b.type)|0;g.push(new Kb[0](b.name,a,b.arraySize))}}if(g.length==0)g.push(new Kb[0]("_unused_float_uniform",2,0));let h=new Kb[1](a,g),i=[];for(let a=0;a<e.length;++a){let b=e[a];if(!c.hasTexture(b.name)){let a=0;if(b.isSignedInt)a=3;else if(b.isUnsignedInt)a=4;else{if(b.precision==="highp")a=1;if(b.type.endsWith("Shadow"))a=2}i.push(new Kb[2](b.name,3,Wa(b.type),a))}}let j=new Kb[3](a,i),k="",l=c.uniformFormats;for(let a=0;a<l.length;++a){let b=l[a]??null;if(b)k+=ab(b,a,0)}k+=ab(h,2,0);let m=c.bindGroupFormats;for(let a=0;a<m.length;++a){let b=m[a]??null;if(b)k+=bb(b,a)}k+=bb(j,1);return{code:k,meshUniformBufferFormat:h,meshBindGroupFormat:j}})(a,((a,b)=>{let c=[];for(let d=0;d<a.length;++d)c.push(Xa(a[d],b));return c})(n,c),b.processingOptions,c),q=p.code;return{vshader:e.src.replace("@@@",h+`
`+i+`
`+q)+"",fshader:f.src.replace("@@@",j+`
`+k+`
`+q)+"",attributes:g,meshUniformBufferFormat:p.meshUniformBufferFormat,meshBindGroupFormat:p.meshBindGroupFormat}},lb=(a,b,c,d)=>{let e={value:c,configurable:!0};if(d)e.writable=!0;Object.defineProperty(a,b,e)},mb=(a,b)=>{let c=Kb[7]();lb(c,"name",a,!1);let d=Object.keys(b);for(let a=0;a<d.length;++a){let e=d[a],f=b[e];lb(f,"name",e,!1);lb(c,e,f,!0)}return c},wb=a=>{let b=a.fragmentOutputTypes;if(b==null)b="vec4";return!Array.isArray(b)?[b]:b},xb=(a,b,c,d,e)=>{let f=c;if(a.isWebGPU)f=b;let g="";if(!d){if(e.useDualSourceBlending)g+=`#define DUAL_SOURCE_BLENDING
`;let b=wb(e);for(let c=0;c<a.maxColorAttachments;++c){g+="#define COLOR_ATTACHMENT_"+c+`
`;let d=b[c],a="vec4";if(d!=null)a=d+"";g+="#define outType_"+c+" "+a+`
`}}return g+f},yb=(a,b,c,d)=>{let e="fragment";if(c)e="vertex";let f=a.getWGSLEnables(b,e,!c&&d.useDualSourceBlending);if(!c){let a=wb(d);for(let c=0;c<b.maxColorAttachments;++c){let e=a[c],b="vec4";if(e!=null)b=e+"";f+="alias pcOutType"+c+" = "+O.get(b)+`;
`}}return f},zb=function(a,b){let c="",d=(a,b)=>{c+="#define "+b+" "+a+`
`};a.capsDefines.forEach(d);c+=`
`;if(b!=null)b.forEach(d);return c+`
`},Ab=function(a){return"#define SHADER_NAME "+a+`
`},Bb=function(a){return a.isWebGPU?`#version 450
`:`#version 300 es
`},Cb=function(a,b){if(b&&b!=="highp"&&b!=="mediump"&&b!=="lowp")b=null;if(b){if(b==="highp"&&a.maxPrecision!="highp")b="mediump";if(b==="mediump"&&a.maxPrecision=="lowp")b="lowp"}let c=b?b+"":a.precision,d=`
`,e="float,int,usampler2D,isampler2D,sampler2DShadow,samplerCubeShadow,sampler2DArray".split(",");for(let a=0;a<e.length;++a)d+="            precision "+c+" "+e[a]+`;
`;return d+"        "},Db=function(a){let d={},b=0,c=a.indexOf("attribute");while(c>=0){if(c>0&&a.charAt(c-1)=="/")break;let e=!1;if(c>0){let b=a.lastIndexOf(`
`,c);b=b!=-1?b+1|0:0;if(a.slice(b,c).includes("#"))e=!0}if(!e){let e=a.indexOf(";",c),g=a.slice(a.lastIndexOf(" ",e)+1|0,e);if(d[g]){}else{let a=Eb[g];if(a!==void 0)d[g]=a;else{d[g]="ATTR"+b;b=b+1|0}}}c=a.indexOf("attribute",c+1|0)}return d};let q=/[ \t]*#(ifn?def|if|endif|else|elif|define|undef|extension|include)/g,r=/define[ \t]+([^\n]+)\r?(?:\n|$)/g,s=/extension[ \t]+([\w-]+)[ \t]*:[ \t]*(enable|require)/g,t=/undef[ \t]+([^\n]+)\r?(?:\n|$)/g,u=/(ifdef|ifndef|if)[ \t]*([^\r\n]+)\r?\n/g,v=/(endif|else|elif)(?:[ \t]+([^\r\n]*))?\r?\n?/g,w=/\{?[\w-]+\}?/,x=/(!|\s)?defined\(([\w-]+)\)/,y=/!?defined\s*\([^)]*\)/g,z=/!?defined\s*$/,A=/([a-z_]\w*)\s*(==|!=|<|<=|>|>=)\s*([\w"']+)/i,B=/[+\-]/g,C=/include[ \t]+"([\w-]+)(?:\s*,\s*([\w-]+))?"/g,D=/\{i\}/g,E=/(pcFragColor[1-8])\b/g,F=/^\d+(?:\.\d+)?$/,G=/\/\*[\s\S]*?\*\/|([^\\:]|^)\/\/.*$/gm,H=/\r?\n/,I=/(\n\n){3,}/g,J;let O=(()=>{let a=new Map,b="float,f32,vec2,vec2f,vec3,vec3f,vec4,vec4f,int,i32,ivec2,vec2i,ivec3,vec3i,ivec4,vec4i,uint,u32,uvec2,vec2u,uvec3,vec3u,uvec4,vec4u".split(",");for(let c=0;c<b.length;c+=2)a.set(b[c],b[c+1]);return a})(),P=["view","mesh","mesh_ub"],Q="POSITION,NORMAL,BLENDWEIGHT,BLENDINDICES,COLOR,TEXCOORD0,TEXCOORD1,TEXCOORD2,TEXCOORD3,TEXCOORD4,TEXCOORD5,TEXCOORD6,TEXCOORD7,TANGENT".split(","),Z={};for(let a=0;a<16;++a){if(a<Q.length)Z[Q[a]]=a;Z["ATTR"+a]=a}let R=Z,S="bool,int,float,vec2,vec3,vec4,ivec2,ivec3,ivec4,bvec2,bvec3,bvec4,mat2,mat3,mat4,sampler2D,samplerCube,,sampler2DShadow,samplerCubeShadow,sampler3D,,,,,sampler2DArray,uint,uvec2,uvec3,uvec4,,,,,,,,,,,,,isampler2D,usampler2D,isamplerCube,usamplerCube,isampler3D,usampler3D,isampler2DArray,usampler2DArray".split(","),T="bool,i32,f32,vec2f,vec3f,vec4f,vec2i,vec3i,vec4i,vec2<bool>,vec3<bool>,vec4<bool>,mat2x2f,mat3x3f,mat4x4f,texture_2d<f32>,texture_cube<f32>,array<f32>,texture_depth_2d,texture_depth_cube,texture_3d<f32>,array<vec2<f32>>,array<vec3<f32>>,array<vec4<f32>>,array<mat4x4<f32>>,texture_2d_array<f32>,u32,vec2u,vec3u,vec4u,array<i32>,array<u32>,array<bool>,array<vec2i>,array<vec2u>,array<vec2b>,array<vec3i>,array<vec3u>,array<vec3b>,array<vec4i>,array<vec4u>,array<vec4b>,texture_2d<i32>,texture_2d<u32>,texture_cube<i32>,texture_cube<u32>,texture_3d<i32>,texture_3d<u32>,texture_2d_array<i32>,texture_2d_array<u32>".split(","),U=/((?:vec|mat\dx)[234])([fiub])/,Y={f:"f32",i:"i32",u:"u32",b:"bool"},X;{let a=new Map;for(let b=0;b<T.length;++b){let d=T[b];a.set(d,b);let c=U.exec(d);if(c!=null)a.set(d.replace(U,c[1]+"<"+Y[c[2]]+">"),b)}X=a}let V=X,W=",,,,,,rgba8unorm,rgba8unorm,bc1-rgba-unorm,bc2-rgba-unorm,bc3-rgba-unorm,,rgba16float,,rgba32float,r32float,depth32float,depth24plus-stencil8,rg11b10ufloat,,rgba8unorm-srgb,,etc2-rgb8unorm,etc2-rgba8unorm,,,,,astc-4x4-unorm,,,bgra8unorm,r8sint,r8uint,r16sint,r16uint,r32sint,r32uint,rg8sint,rg8uint,rg16sint,rg16uint,rg32sint,rg32uint,rgba8sint,rgba8uint,rgba16sint,rgba16uint,rgba32sint,rgba32uint,r16float,rg16float,r8unorm,rg8unorm,bc1-rgba-unorm-srgb,bc2-rgba-unorm-srgb,bc3-rgba-unorm-srgb,,,,,etc2-rgb8unorm-srgb,etc2-rgba8unorm-srgb,astc-4x4-unorm-srgb,bgra8unorm-srgb,bc6h-rgb-float,bc6h-rgb-ufloat,bc7-rgba-unorm,bc7-rgba-unorm-srgb,depth16unorm,rg32float,rgb9e5ufloat,rg8snorm,rgba8snorm,rgb10a2unorm,rgb10a2uint".split(",");let $lh0=(function(){const R=(v,m)=>Math.ceil(v/m)*m,C=[1,1,1,2,3,4,2,3,4,2,3,4,8,12,16,,,,,,,,,,,,1,2,3,4],U={0:32,1:30,2:17,3:21,4:22,5:23,6:33,7:36,8:39,9:35,10:38,11:41,14:24,26:31,27:34,28:37,29:40};class UF{get isArrayType(){return this.count>0}constructor(n,t,k=0){this.shortName=n;this.name=k?`${n}[0]`:n;this.type=t;const c=this.numComponents=C[t];this.updateType=k>0&&U[t]!==undefined?U[t]:t;this.count=k;this.byteSize=(k?R(c,4):c)*4*(k||1)}calculateOffset(o){this.offset=R(o,this.count?16:this.byteSize<=8?this.byteSize:16)/4}}class UBF{byteSize=0;map=new Map;constructor(d,u){this.scope=d.scope;this.uniforms=u;let o=0;for(const x of u){x.calculateOffset(o);o=x.offset*4+x.byteSize;x.scopeId=this.scope.resolve(x.name);this.map.set(x.name,x)}this.byteSize=R(o,16)}get(n){return this.map.get(n)}}let I=0;class B{slot=-1;scopeId=null;constructor(n,v){this.name=n;this.visibility=v}}class BU extends B{}class BSB extends B{format="";constructor(n,v,r=false){super(n,v);this.readOnly=r}}class BT extends B{samplerName=null;constructor(n,v,d="2d",s=0,h=true,m=null,u=false){super(n,v);this.textureDimension=d;this.multisampled=u;this.hasSampler=!u&&h;this.samplerName=u?null:m??`${n}_sampler`;this.sampleType=u&&!s?1:s}}class BST extends B{constructor(n,f=7,d="2d",w=true,r=false){super(n,4);this.format=f;this.textureDimension=d;this.write=w;this.read=r}}class BG{uniformBufferFormats=[];textureFormats=[];storageTextureFormats=[];storageBufferFormats=[];constructor(d,fs){this.id=I++;let s=0;for(const f of fs){f.slot=s++;if(f instanceof BT&&f.hasSampler)s++;(f instanceof BU?this.uniformBufferFormats:f instanceof BT?this.textureFormats:f instanceof BST?this.storageTextureFormats:this.storageBufferFormats).push(f)}this.device=d;const sc=d.scope,idx=(a,r)=>{const m=new Map;a.forEach((f,i)=>{m.set(f.name,i);if(r)f.scopeId=sc.resolve(f.name)});return m};this.bufferFormatsMap=idx(this.uniformBufferFormats,0);this.textureFormatsMap=idx(this.textureFormats,1);this.storageTextureFormatsMap=idx(this.storageTextureFormats,1);this.storageBufferFormatsMap=idx(this.storageBufferFormats,1);this.impl=d.createBindGroupFormatImpl(this)}destroy(){this.impl.destroy()}getTexture(n){return this.textureFormats[this.textureFormatsMap.get(n)]??null}getStorageTexture(n){return this.storageTextureFormats[this.storageTextureFormatsMap.get(n)]??null}loseContext(){}}const F=[UF,UBF,BT,BG,BU,BSB,BST,()=>class{},f=>class UniformLine{constructor(l,s){const v=f(l,s);Object.setPrototypeOf(v,new.target.prototype);return v}}];;return {get "F"(){return F}}})();let Kb=$lh0["F"];let xa=/^[ \t]*(attribute|varying|uniform)[\t ]+/gm,ya=/^[ \t]*(attribute|varying|uniform)[ \t]*([^;]+)(;+)/gm,za=/^[ \t]*var\s*(?:(<storage,[^>]*>)\s*([\w\d_]+)\s*:\s*(.*?)\s*;|(<(?!storage,)[^>]*>)?\s*([\w\d_]+)\s*:\s*(texture_.*|storage_texture_.*|storage\w.*|external_texture|sampler(?:_comparison)?)\s*;)\s*$/gm,Aa=/(?:@interpolate\([^)]*\)\s*)?([\w]+)\s*:\s*([\w<>]+)/,Ba=/(@vertex|@fragment)\s*fn\s+\w+\s*\(\s*(\w+)\s*:[\s\S]*?\{/,Ca=/\.fragDepth\s*=/,Da=/\.sampleMask\s*=(?!=)/,Ea=/\s+/g,Fa=/[\s:]+/,Ga=/array<([^,]+),\s*([^>]+)>/,Ha=/^\s*var\s+(\w+)\s*:\s*(texture_\w+)(?:<(\w+)>)?;\s*$/,Ia=/^\s*var\s+([\w\d_]+)\s*:\s*(texture_storage_2d|texture_storage_2d_array)<([\w\d_]+),\s*(\w+)>\s*;\s*$/,Ja=/^\s*var\s*<storage,\s*(read_write|read)?>\s*([\w\d_]+)\s*:\s*(.*)\s*;\s*$/,Ka=/^\s*var\s+([\w\d_]+)\s*:\s*texture_external;\s*$/,La=/^\s*var\s+([\w\d_]+)\s*:\s*(sampler|sampler_comparison)\s*;\s*$/,Ma=["position,vec4f,position,pcPosition,0,1","frontFacing,bool,front_facing,pcFrontFacing,0,0","sampleIndex,u32,sample_index,pcSampleIndex,0,0","sampleMask,u32,sample_mask,pcSampleMask,0,0","primitiveIndex,u32,primitive_index,pcPrimitiveIndex,1,0"],Na=["vertexIndex,u32,vertex_index,pcVertexIndex,0,1","instanceIndex,u32,instance_index,pcInstanceIndex,0,0"],Oa={texture_1d:"1d",texture_2d:"2d",texture_2d_array:"2d-array",texture_3d:"3d",texture_cube:"cube",texture_cube_array:"cube-array",texture_multisampled_2d:"2d",texture_depth_2d:"2d",texture_depth_2d_array:"2d-array",texture_depth_cube:"cube",texture_depth_cube_array:"cube-array",texture_depth_multisampled_2d:"2d",texture_external:"2d"},Va;{let a=new Map,b=W;for(let c=0;c<W.length;++c){let d=b[c];if(d!="")a.set(d,c)}Va=a}let Pa=Va,Qa={f32:"WrappedF32",i32:"WrappedI32",u32:"WrappedU32",vec2f:"WrappedVec2F",vec2i:"WrappedVec2I",vec2u:"WrappedVec2U"};let hb=/[ \t]*(\battribute\b|\bvarying\b|\buniform\b)/g,ib=/(\battribute\b|\bvarying\b|\bout\b|\buniform\b)[ \t]*([^;]+)(;+)/g,jb=/([\w-]+)\[(.*?)\]/,kb=/\s+/g;let Hb={vertex_position:"POSITION",vertex_normal:"NORMAL",vertex_tangent:"TANGENT",vertex_color:"COLOR",vertex_boneIndices:"BLENDINDICES",vertex_boneWeights:"BLENDWEIGHT"};for(let a=0;a<8;++a)Hb["vertex_texCoord"+a]="TEXCOORD"+a;let Eb=Hb,Gb="supportsShaderF16,enable f16,supportsSubgroups,enable subgroups,supportsSubgroupId,requires subgroup_id,supportsUnrestrictedPointerParameters,requires unrestricted_pointer_parameters,supportsPointerCompositeAccess,requires pointer_composite_access,supportsPacked4x8IntegerDotProduct,requires packed_4x8_integer_dot_product,supportsTextureAndSamplerLet,requires texture_and_sampler_let".split(",");let Ib;Ib=mb("ShaderDefinitionUtils",{createDefinition:(a,b)=>{let k=Ib;b,a;let n=b.name,c="Untitled";if(n!=null)c=n+"";let d=k.getDefinesCode(a,b.vertexDefines),e=k.getDefinesCode(a,b.fragmentDefines),f=b.shaderLanguage==="wgsl",g="",h="";if(f){g=`
                `+yb(k,a,!0,b)+`
                `+d+`
                `+`
#ifdef CAPS_SHADER_F16
    alias half = f16;
    alias half2 = vec2<f16>;
    alias half3 = vec3<f16>;
    alias half4 = vec4<f16>;
    alias half2x2 = mat2x2<f16>;
    alias half3x3 = mat3x3<f16>;
    alias half4x4 = mat4x4<f16>;
#else
    alias half = f32;
    alias half2 = vec2f;
    alias half3 = vec3f;
    alias half4 = vec4f;
    alias half2x2 = mat2x2f;
    alias half3x3 = mat3x3f;
    alias half4x4 = mat4x4f;
#endif
`+`
                `+`
#define VERTEXSHADER
`+`
                `+`

#define WEBGPU

// convert clip space position into texture coordinates for sampling scene grab textures
fn getGrabScreenPos(clipPos: vec4<f32>) -> vec2<f32> {
    var uv: vec2<f32> = (clipPos.xy / clipPos.w) * 0.5 + vec2<f32>(0.5);
    uv.y = 1.0 - uv.y;
    return uv;
}

// convert uv coordinates to sample image effect texture (render target texture rendered without
// forward renderer which does the flip in the projection matrix)
fn getImageEffectUV(uv: vec2<f32>) -> vec2<f32> {
    var modifiedUV: vec2<f32> = uv;
    modifiedUV.y = 1.0 - modifiedUV.y;
    return modifiedUV;
}

// types wrapped in size aligned structures to ensure correct alignment in uniform buffer arrays
struct WrappedF32 { @size(16) element: f32 }
struct WrappedI32 { @size(16) element: i32 }
struct WrappedU32 { @size(16) element: u32 }
struct WrappedVec2F { @size(16) element: vec2f }
struct WrappedVec2I { @size(16) element: vec2i }
struct WrappedVec2U { @size(16) element: vec2u }
`+`
                `+b.vertexCode+`
            `;h=`
                `+yb(k,a,!1,b)+`
                `+e+`
                `+`
#ifdef CAPS_SHADER_F16
    alias half = f16;
    alias half2 = vec2<f16>;
    alias half3 = vec3<f16>;
    alias half4 = vec4<f16>;
    alias half2x2 = mat2x2<f16>;
    alias half3x3 = mat3x3<f16>;
    alias half4x4 = mat4x4<f16>;
#else
    alias half = f32;
    alias half2 = vec2f;
    alias half3 = vec3f;
    alias half4 = vec4f;
    alias half2x2 = mat2x2f;
    alias half3x3 = mat3x3f;
    alias half4x4 = mat4x4f;
#endif
`+`
                `+`
`+`
                `+`

#define WEBGPU

// convert clip space position into texture coordinates for sampling scene grab textures
fn getGrabScreenPos(clipPos: vec4<f32>) -> vec2<f32> {
    var uv: vec2<f32> = (clipPos.xy / clipPos.w) * 0.5 + vec2<f32>(0.5);
    uv.y = 1.0 - uv.y;
    return uv;
}

// convert uv coordinates to sample image effect texture (render target texture rendered without
// forward renderer which does the flip in the projection matrix)
fn getImageEffectUV(uv: vec2<f32>) -> vec2<f32> {
    var modifiedUV: vec2<f32> = uv;
    modifiedUV.y = 1.0 - modifiedUV.y;
    return modifiedUV;
}

// types wrapped in size aligned structures to ensure correct alignment in uniform buffer arrays
struct WrappedF32 { @size(16) element: f32 }
struct WrappedI32 { @size(16) element: i32 }
struct WrappedU32 { @size(16) element: u32 }
struct WrappedVec2F { @size(16) element: vec2f }
struct WrappedVec2I { @size(16) element: vec2i }
struct WrappedVec2U { @size(16) element: vec2u }
`+`
                `+b.fragmentCode+`
            `}else{b;g=k.versionCode(a)+xb(a,`

// texelFetch support and others
#extension GL_EXT_samplerless_texture_functions : require

#define texture2D(res, uv) texture(sampler2D(res, res ## _sampler), uv)
#define itexture2D(res, uv) texture(isampler2D(res, res ## _sampler), uv)
#define utexture2D(res, uv) texture(usampler2D(res, res ## _sampler), uv)

#define TEXTURE_PASS(name) name, name ## _sampler
#define TEXTURE_ACCEPT(name) texture2D name, sampler name ## _sampler
#define TEXTURE_ACCEPT_HIGHP TEXTURE_ACCEPT

#define GL2
#define WEBGPU
#define VERTEXSHADER
#define gl_VertexID gl_VertexIndex
#define gl_InstanceID gl_InstanceIndex
`,`

// WEBGL_multi_draw
#extension GL_ANGLE_multi_draw : enable

#define attribute in
#define varying out
#define texture2D texture
#define utexture2D texture
#define itexture2D texture
#define GL2
#define VERTEXSHADER

#define TEXTURE_PASS(name) name
#define TEXTURE_ACCEPT(name) sampler2D name
#define TEXTURE_ACCEPT_HIGHP(name) highp sampler2D name
`,!0,b)+d+(k.precisionCode(a)+"")+`
                `+`

// convert clip space position into texture coordinates to sample scene grab textures
vec2 getGrabScreenPos(vec4 clipPos) {
    vec2 uv = (clipPos.xy / clipPos.w) * 0.5 + 0.5;

    #ifdef WEBGPU
        uv.y = 1.0 - uv.y;
    #endif

    return uv;
}

// convert uv coordinates to sample image effect texture (render target texture rendered without
// forward renderer which does the flip in the projection matrix)
vec2 getImageEffectUV(vec2 uv) {
    #ifdef WEBGPU
        uv.y = 1.0 - uv.y;
    #endif

    return uv;
}
`+`
                `+k.getShaderNameCode(c)+`
                `+b.vertexCode;b;let i=b.fragmentPreamble;h=(i?i+"":"")+k.versionCode(a)+xb(a,`

// texelFetch support and others
#extension GL_EXT_samplerless_texture_functions : require

#ifndef outType_0
#define outType_0 vec4
#endif
#ifndef outType_1
#define outType_1 vec4
#endif
#ifndef outType_2
#define outType_2 vec4
#endif
#ifndef outType_3
#define outType_3 vec4
#endif
#ifndef outType_4
#define outType_4 vec4
#endif
#ifndef outType_5
#define outType_5 vec4
#endif
#ifndef outType_6
#define outType_6 vec4
#endif
#ifndef outType_7
#define outType_7 vec4
#endif

#ifdef DUAL_SOURCE_BLENDING
layout(location = 0, index = 0) out highp outType_0 pcFragColor0;
layout(location = 0, index = 1) out highp outType_0 pcFragColorSecondary;
#else
layout(location = 0) out highp outType_0 pcFragColor0;
layout(location = 1) out highp outType_1 pcFragColor1;
layout(location = 2) out highp outType_2 pcFragColor2;
layout(location = 3) out highp outType_3 pcFragColor3;
layout(location = 4) out highp outType_4 pcFragColor4;
layout(location = 5) out highp outType_5 pcFragColor5;
layout(location = 6) out highp outType_6 pcFragColor6;
layout(location = 7) out highp outType_7 pcFragColor7;
#endif

#define gl_FragColor pcFragColor0

#define texture2D(res, uv) texture(sampler2D(res, res ## _sampler), uv)
#define texture2DBias(res, uv, bias) texture(sampler2D(res, res ## _sampler), uv, bias)
#define texture2DLod(res, uv, lod) textureLod(sampler2D(res, res ## _sampler), uv, lod)
#define textureCube(res, uv) texture(samplerCube(res, res ## _sampler), uv)
#define textureCubeLod(res, uv, lod) textureLod(samplerCube(res, res ## _sampler), uv, lod)
#define textureShadow(res, uv) textureLod(sampler2DShadow(res, res ## _sampler), uv, 0.0)
#define itexture2D(res, uv) texture(isampler2D(res, res ## _sampler), uv)
#define utexture2D(res, uv) texture(usampler2D(res, res ## _sampler), uv)

// deprecated defines
#define texture2DLodEXT texture2DLodEXT_is_no_longer_supported_use_texture2DLod_instead
#define texture2DProjLodEXT texture2DProjLodEXT_is_no_longer_supported_use_texture2DProjLod
#define textureCubeLodEXT textureCubeLodEXT_is_no_longer_supported_use_textureCubeLod_instead
#define texture2DGradEXT texture2DGradEXT_is_no_longer_supported_use_texture2DGrad_instead
#define texture2DProjGradEXT texture2DProjGradEXT_is_no_longer_supported_use_texture2DProjGrad_instead
#define textureCubeGradEXT textureCubeGradEXT_is_no_longer_supported_use_textureCubeGrad_instead

// TODO: implement other texture sampling macros
// #define texture2DProj textureProj
// #define texture2DProjLod textureProjLod
// #define texture2DGrad textureGrad
// #define texture2DProjGrad textureProjGrad
// #define textureCubeGrad textureGrad

// pass / accept shadow map as a function parameter, passes both the texture as well as sampler
// as the combined sampler can be only created at a point of use
#define SHADOWMAP_PASS(name) name, name ## _sampler
#define SHADOWMAP_ACCEPT(name) texture2D name, sampler name ## _sampler
#define TEXTURE_PASS(name) name, name ## _sampler
#define TEXTURE_ACCEPT(name) texture2D name, sampler name ## _sampler
#define TEXTURE_ACCEPT_HIGHP TEXTURE_ACCEPT

#define GL2
#define WEBGPU
`,`

#ifdef DUAL_SOURCE_BLENDING
#extension GL_EXT_blend_func_extended : require
#endif

#ifndef outType_0
#define outType_0 vec4
#endif

#ifdef DUAL_SOURCE_BLENDING
layout(location = 0, index = 0) out highp outType_0 pcFragColor0;
layout(location = 0, index = 1) out highp outType_0 pcFragColorSecondary;
#else
layout(location = 0) out highp outType_0 pcFragColor0;

#if COLOR_ATTACHMENT_1
layout(location = 1) out highp outType_1 pcFragColor1;
#endif

#if COLOR_ATTACHMENT_2
layout(location = 2) out highp outType_2 pcFragColor2;
#endif

#if COLOR_ATTACHMENT_3
layout(location = 3) out highp outType_3 pcFragColor3;
#endif

#if COLOR_ATTACHMENT_4
layout(location = 4) out highp outType_4 pcFragColor4;
#endif

#if COLOR_ATTACHMENT_5
layout(location = 5) out highp outType_5 pcFragColor5;
#endif

#if COLOR_ATTACHMENT_6
layout(location = 6) out highp outType_6 pcFragColor6;
#endif

#if COLOR_ATTACHMENT_7
layout(location = 7) out highp outType_7 pcFragColor7;
#endif
#endif

#define gl_FragColor pcFragColor0

#define varying in

#define texture2D texture
#define texture2DBias texture
#define textureCube texture
#define texture2DProj textureProj
#define texture2DLod textureLod
#define texture2DProjLod textureProjLod
#define textureCubeLod textureLod
#define texture2DGrad textureGrad
#define texture2DProjGrad textureProjGrad
#define textureCubeGrad textureGrad
#define utexture2D texture
#define itexture2D texture

// deprecated defines
#define texture2DLodEXT texture2DLodEXT_is_no_longer_supported_use_texture2DLod_instead
#define texture2DProjLodEXT texture2DProjLodEXT_is_no_longer_supported_use_texture2DProjLod
#define textureCubeLodEXT textureCubeLodEXT_is_no_longer_supported_use_textureCubeLod_instead
#define texture2DGradEXT texture2DGradEXT_is_no_longer_supported_use_texture2DGrad_instead
#define texture2DProjGradEXT texture2DProjGradEXT_is_no_longer_supported_use_texture2DProjGrad_instead
#define textureCubeGradEXT textureCubeGradEXT_is_no_longer_supported_use_textureCubeGrad_instead

// sample shadows using textureGrad to remove derivatives in the dynamic loops (which are used by
// clustered lighting) - as DirectX shader compiler tries to unroll the loops and takes long time
// to compile the shader. Using textureLod would be even better, but WebGl does not translate it to
// lod instruction for DirectX correctly and uses SampleCmp instead of SampleCmpLevelZero or similar.
#define textureShadow(res, uv) textureGrad(res, uv, vec2(1, 1), vec2(1, 1))

// pass / accept shadow map or texture as a function parameter, on webgl this is simply passed as is
// but this is needed for WebGPU
#define SHADOWMAP_PASS(name) name
#define SHADOWMAP_ACCEPT(name) sampler2DShadow name
#define TEXTURE_PASS(name) name
#define TEXTURE_ACCEPT(name) sampler2D name
#define TEXTURE_ACCEPT_HIGHP(name) highp sampler2D name

#define GL2
`,!1,b)+e+k.precisionCode(a)+`
                `+`

// convert clip space position into texture coordinates to sample scene grab textures
vec2 getGrabScreenPos(vec4 clipPos) {
    vec2 uv = (clipPos.xy / clipPos.w) * 0.5 + 0.5;

    #ifdef WEBGPU
        uv.y = 1.0 - uv.y;
    #endif

    return uv;
}

// convert uv coordinates to sample image effect texture (render target texture rendered without
// forward renderer which does the flip in the projection matrix)
vec2 getImageEffectUV(vec2 uv) {
    #ifdef WEBGPU
        uv.y = 1.0 - uv.y;
    #endif

    return uv;
}
`+`
                `+k.getShaderNameCode(c)+`
                `+b.fragmentCode}let i=b.shaderLanguage;if(i==null)i="glsl";return{name:c,shaderLanguage:i,attributes:b.attributes,vshader:g,vincludes:b.vertexIncludes,fincludes:b.fragmentIncludes,fshader:h,feedbackVaryings:b.feedbackVaryings,feedbackVaryingsMode:b.feedbackVaryingsMode,useTransformFeedback:b.useTransformFeedback,meshUniformBufferFormat:b.meshUniformBufferFormat,meshBindGroupFormat:b.meshBindGroupFormat,useDualSourceBlending:!!b.useDualSourceBlending}},getWGSLEnables:(a,b,c=!1)=>{let i=!!c,e="";if(a.supportsShaderF16)e+=`enable f16;
`;if(b=="fragment"){if(a.supportsPrimitiveIndex)e+=`enable primitive_index;
`;if(i)e+=`enable dual_source_blending;
`}for(let c=2;c<Gb.length;c+=2){if(c==6&&b=="compute"&&a.supportsLinearIndexing)e+=`requires linear_indexing;
`;if(a[Gb[c]])e+=Gb[c+1]+`;
`}return e},getDefinesCode:zb,getShaderNameCode:Ab,versionCode:Bb,precisionCode:Cb,collectAttributes:Db});let Jb=Ib;let preprocess=(a,b=void 0,c)=>{if(b===void 0)b=new Map;if(c===void 0)c={};return e(a,b,c)},createDefinition=(a,b)=>Jb.createDefinition(a,b);export{preprocess,createDefinition,runImpl as processWgsl,run as processGlsl};