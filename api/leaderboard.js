'use strict';
const x = require('../lib/x-oauth');
function config(){return {url:(process.env.SUPABASE_URL||process.env.NEXT_PUBLIC_SUPABASE_URL||'').replace(/\\/$/,''),key:process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY||''};}
async function db(path){const c=config();if(!c.url||!c.key)throw new Error('Leaderboard storage is not configured.');const r=await fetch(c.url+'/rest/v1/'+path,{headers:{apikey:c.key,...(c.key.startsWith('sb_secret_')?{}:{Authorization:'Bearer '+c.key})}});if(!r.ok)throw new Error('Leaderboard storage unavailable ('+r.status+').');return r.json();}
module.exports=async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({ok:false});}
 try{
  const [entries,refs]=await Promise.all([
   db('airdrop_entries?select=x_user_id,x_username,created_at&x_follow_verified=eq.true&x_like_verified=eq.true&x_repost_verified=eq.true&order=created_at.asc&limit=10000'),
   db('vibez_referrals?select=referrer_x_user_id&limit=10000')
  ]);
  const counts={};(refs||[]).forEach(r=>{counts[r.referrer_x_user_id]=(counts[r.referrer_x_user_id]||0)+1;});
  const unique=new Map();(entries||[]).forEach(e=>{if(e.x_user_id&&e.x_username&&!unique.has(e.x_user_id))unique.set(e.x_user_id,e);});
  const ranked=Array.from(unique.values()).map(e=>({id:e.x_user_id,u:e.x_username,r:counts[e.x_user_id]||0,joinedAt:e.created_at}));
  ranked.sort((a,b)=>b.r-a.r||String(a.joinedAt).localeCompare(String(b.joinedAt)));
  const session=x.ready()?await x.loadSession(req):null;
  const me=session?ranked.findIndex(e=>e.id===session.x_user_id):-1;
  return res.status(200).json({ok:true,total:ranked.length,rows:ranked.slice(0,300).map(({u,r})=>({u,r})),me:me<0?null:{rank:me+1,refs:ranked[me].r}});
 }catch(e){console.error('Leaderboard fetch failed:',e.message);return res.status(503).json({ok:false,rows:[],total:0,message:'Leaderboard is temporarily unavailable.'});}
};
