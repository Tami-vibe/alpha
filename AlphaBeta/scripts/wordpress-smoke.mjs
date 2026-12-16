const state=process.env.ALPHABETA_STATE || '.local'
import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
export async function wordpressSmoke({js,wait,goto,capture,product}){
 const root='http://127.0.0.1:9487'
 const result=JSON.parse(await readFile(state+'/wp-qa/result.json','utf8'))
 const pw=await readFile(state+'/wp-qa/login.txt','utf8')
 await goto(root,"!!document.querySelector('.ab-hero h1')")
 assert.equal(await js("document.querySelector('.ab-hero h1').innerText"),'Assistenza Aurora Torino')
 await wait("document.querySelector('.ab-slides img')?.naturalWidth>0")
 await wait("document.querySelectorAll('.ab-controls button').length===3")
 await js("document.querySelectorAll('.ab-controls button')[1].click()")
 assert.equal(await js("document.querySelectorAll('.ab-controls button')[1].getAttribute('aria-pressed')"),'true')
 await capture('builder-wordpress-front')
 await goto(root+'/wp-login.php',"!!document.querySelector('#user_login')")
 await js(`document.getElementById('user_login').value='admin';document.getElementById('user_pass').value=${JSON.stringify(pw)};document.getElementById('loginform').requestSubmit()`)
 await wait("!!document.querySelector('#wpadminbar')")
 const editor=root+'/wp-admin/post.php?post='+result.id+'&action=edit'
 await goto(editor,"window.wp?.data.select('core/block-editor')?.getBlocks()?.length>0")
 const blocks="wp.data.select('core/block-editor').getBlocks()"
 const flatten=`(function flatten(bs){return bs.flatMap(b=>[b,...flatten(b.innerBlocks)])})(${blocks})`
 const counts=await js(`${flatten}.map(b=>[b.name,b.isValid]).reduce((a,[name,valid])=>{a[name]=(a[name]||0)+1;if(!valid)a.invalid=(a.invalid||0)+1;return a},{})`)
 assert.ok(counts['core/image']>=3 && counts['core/heading']>=3 && counts['core/paragraph']>=2)
 assert.equal(counts.invalid,undefined)
 const newHeading='Aurora · edited in Gutenberg'
 await js(`{const h=${flatten}.find(b=>b.name==='core/heading'&&b.attributes.level===1);wp.data.dispatch('core/block-editor').updateBlockAttributes(h.clientId,{content:${JSON.stringify(newHeading)}});wp.data.dispatch('core/block-editor').selectBlock(h.clientId)}`)
 await js("wp.data.dispatch('core/editor').savePost().then(()=>true)")
 await goto(editor,`window.wp?.data.select('core/block-editor')?.getBlocks()?.length>0`)
 await wait(`${flatten}.some(b=>b.name==='core/heading'&&String(b.attributes.content)===${JSON.stringify(newHeading)})`)
 await js("const close=document.querySelector('.components-modal__header button[aria-label=Close], .components-modal__header button[aria-label=Dismiss]');close?.click()")
 await js(`{const h=${flatten}.find(b=>b.name==='core/heading'&&b.attributes.level===1);wp.data.dispatch('core/block-editor').selectBlock(h.clientId);const canvas=document.querySelector('iframe[name=editor-canvas]')?.contentDocument;canvas?.getElementById('block-'+h.clientId)?.scrollIntoView({block:'center'})}`)
 await capture('builder-gutenberg')
 await js(`wp.apiFetch({path:'/wp/v2/templates/alphabeta-site//front-page',method:'POST',data:{content:wp.blocks.serialize(${blocks})}}).then(r=>Boolean(r.id))`)
 await goto(root,"document.querySelector('.ab-hero h1')?.innerText==='Aurora · edited in Gutenberg'")
 const proof={...result,browser:product,blocks:counts,headingAfterReload:newHeading}
 await writeFile(state+'/smoke/wordpress-results.json',JSON.stringify(proof,null,2))
 console.log(JSON.stringify(proof))
}
