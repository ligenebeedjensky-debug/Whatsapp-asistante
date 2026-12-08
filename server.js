require("dotenv").config();
const express = require("express");
const fs = require("fs");
const path = require("path");
const QRCode = require("qrcode");
const { Client, LocalAuth } = require("whatsapp-web.js");

const app = express();
app.use(express.json({limit:"1mb"}));
const PORT = process.env.PORT || 3000;
const PASSWORD = process.env.DASHBOARD_PASSWORD;
const STORE_DIR = path.join(__dirname, "data");
const CONTACTS_FILE = path.join(STORE_DIR, "contacts.json");
fs.mkdirSync(STORE_DIR,{recursive:true});

function readContacts(){ try{return JSON.parse(fs.readFileSync(CONTACTS_FILE,"utf8"));}catch{return {};}}
function writeContacts(data){fs.writeFileSync(CONTACTS_FILE,JSON.stringify(data,null,2));}
let contacts=readContacts(), qrData=null, status="Starting WhatsApp…", ready=false;
let groupsCache=[], chatsCache=[];
const authPath=process.env.WHATSAPP_AUTH_PATH || path.join(__dirname,".wwebjs_auth");

function auth(req,res,next){
  if(!PASSWORD){return res.status(503).send("Set DASHBOARD_PASSWORD in Railway Variables or .env before using this dashboard.");}
  const h=req.headers.authorization||"";
  if(h.startsWith("Basic ")){
    const decoded=Buffer.from(h.slice(6),"base64").toString();
    if(decoded==="admin:"+PASSWORD)return next();
  }
  res.set("WWW-Authenticate",'Basic realm="Leonidas WhatsApp"').status(401).send("Login required");
}
app.use(auth);
app.use(express.static(path.join(__dirname,"public")));

const client = new Client({
  authStrategy:new LocalAuth({clientId:"leonidas-assistant",dataPath:authPath}),
  puppeteer:{
    headless:true,
    args:["--no-sandbox","--disable-setuid-sandbox","--disable-dev-shm-usage","--disable-gpu"]
  }
});
client.on("qr", qr => { qrData=qr; ready=false; status="Scan QR code with WhatsApp"; console.log("New WhatsApp QR available in dashboard.");});
client.on("authenticated",()=>{status="Authenticated; loading…";qrData=null;});
client.on("ready",async()=>{
  ready=true;qrData=null;status="Connected";
  try{
    const chats=await client.getChats();
    chatsCache=chats;
    groupsCache=chats.filter(c=>c.isGroup).map(c=>({id:c.id._serialized,name:c.name||"WhatsApp group"}));
  }catch(e){console.error("Could not load chats",e.message);}
});
client.on("auth_failure",m=>{ready=false;status="Authentication failed: "+m;});
client.on("disconnected",m=>{ready=false;status="Disconnected: "+m;});
client.on("message",async msg=>{
  try{
    if(msg.fromMe || msg.from.endsWith("@g.us") || msg.from==="status@broadcast")return;
    const c=await msg.getContact();
    const id=c.id._serialized;
    contacts[id]={
      id, name:c.pushname||c.name||c.number||id.split("@")[0],
      number:c.number||id.split("@")[0], firstSeen:contacts[id]?.firstSeen||new Date().toISOString(),
      lastSeen:new Date().toISOString(), lastMessage:(msg.body||"[media]").slice(0,300),
      source:"incoming WhatsApp"
    };
    writeContacts(contacts);
  }catch(e){console.error("Contact save failed",e.message);}
});
client.initialize().catch(e=>{status="Startup error: "+e.message;console.error(e);});

app.get("/api/status",async(req,res)=>{
  res.json({ready,status,qr:qrData?await QRCode.toDataURL(qrData):null});
});
app.get("/api/contacts",(req,res)=>res.json(Object.values(contacts).sort((a,b)=>(b.lastSeen||"").localeCompare(a.lastSeen||""))));
app.post("/api/contacts/import",async(req,res)=>{
  if(!ready)return res.status(409).json({error:"WhatsApp not connected"});
  try{
    const chats=await client.getChats();
    for(const ch of chats){
      if(ch.isGroup)continue;
      const c=ch.contact; const id=c?.id?._serialized;
      if(!id)continue;
      contacts[id]={id,name:c.pushname||c.name||c.number||id.split("@")[0],number:c.number||id.split("@")[0],
        firstSeen:contacts[id]?.firstSeen||new Date().toISOString(),lastSeen:contacts[id]?.lastSeen||"",source:"imported chat"};
    }
    writeContacts(contacts);res.json({count:Object.keys(contacts).length});
  }catch(e){res.status(500).json({error:e.message});}
});
app.get("/api/groups",async(req,res)=>{
  if(!ready)return res.json(groupsCache);
  try{groupsCache=(await client.getChats()).filter(c=>c.isGroup).map(c=>({id:c.id._serialized,name:c.name}));}catch{}
  res.json(groupsCache);
});
app.get("/api/search-chats",async(req,res)=>{
  if(!ready)return res.status(409).json({error:"WhatsApp not connected"});
  const q=(req.query.q||"").toLowerCase();
  try{
    const chats=await client.getChats();
    const results=[];
    for(const ch of chats){
      const title=ch.name||ch.id.user;
      if(q && !title.toLowerCase().includes(q))continue;
      const msgs=await ch.fetchMessages({limit:30});
      const matches=msgs.filter(m=>(m.body||"").toLowerCase().includes(q)).slice(-3);
      if(!q||matches.length)results.push({id:ch.id._serialized,name:title,isGroup:ch.isGroup,
        matches:matches.map(m=>({date:new Date(m.timestamp*1000).toLocaleString(),body:(m.body||"[media]").slice(0,220)}))});
      if(results.length>=80)break;
    }
    res.json(results);
  }catch(e){res.status(500).json({error:e.message});}
});
app.post("/api/send",(req,res)=>{
  if(!ready)return res.status(409).json({error:"WhatsApp not connected"});
  const {ids,message}=req.body;
  if(!Array.isArray(ids)||!ids.length||!message?.trim())return res.status(400).json({error:"Select contacts and enter a message"});
  if(ids.length>100)return res.status(400).json({error:"Limit each batch to 100 recipients"});
  res.json({accepted:ids.length,note:"Sending started. Keep this page open; check the results below."});
  (async()=>{
    for(const id of ids){
      try{
        // Respect a small delay between individual messages; only message people who expect it.
        await client.sendMessage(id,message.trim());
        console.log("Sent to",id);
        await new Promise(r=>setTimeout(r,1800));
      }catch(e){console.error("Send failed for",id,e.message);}
    }
  })();
});
app.post("/api/group-add",(req,res)=>{
  if(!ready)return res.status(409).json({error:"WhatsApp not connected"});
  const {groupId,contactIds}=req.body;
  if(!groupId||!Array.isArray(contactIds)||!contactIds.length)return res.status(400).json({error:"Choose a group and contacts"});
  res.json({started:true,note:"Group participant requests started. WhatsApp group privacy/admin settings may prevent adding some people."});
  (async()=>{
    try{
      const chat=await client.getChatById(groupId);
      if(!chat.isGroup)throw new Error("Selected chat is not a group");
      for(const id of contactIds){
        try{console.log("Group add result",id,await chat.addParticipants([id]));}
        catch(e){console.error("Could not add",id,e.message);}
        await new Promise(r=>setTimeout(r,1500));
      }
    }catch(e){console.error("Group action failed",e.message);}
  })();
});
app.listen(PORT,"0.0.0.0",()=>console.log(`Leonidas dashboard listening on ${PORT}`));