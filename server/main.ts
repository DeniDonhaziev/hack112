import 'reflect-metadata';
import {All, Controller, Module, Req, Res} from '@nestjs/common';
import {NestFactory} from '@nestjs/core';
import express, {type Request as HttpRequest,type Response as HttpResponse} from 'express';
import {Pool} from 'pg';
import next from 'next';
import {PostgresStorage} from './storage.js';

if (!process.env.DATABASE_URL) throw new Error('Укажите DATABASE_URL в .env');
const pool=new Pool({connectionString:process.env.DATABASE_URL});
const storage=new PostgresStorage(pool);
await storage.initialize();
const domainPath='../server/index.js';
const {default:domain}=await import(domainPath);
const frontend=next({dev:process.argv.includes('--dev')});
await frontend.prepare();

@Controller('api')
class CampusController {
  @All('*path')
  async handle(@Req() req:HttpRequest,@Res() res:HttpResponse) {
    const origin=process.env.PUBLIC_ORIGIN || 'http://localhost:'+Number(process.env.PORT||3000);
    const headers=new Headers();
    for(const [key,value] of Object.entries(req.headers)) if(typeof value==='string') headers.set(key,value);
    headers.delete('oai-authenticated-user-id');
    headers.delete('oai-authenticated-user-email');
    headers.set('cf-connecting-ip',req.socket.remoteAddress||'local');
    const request=new Request(new URL(req.originalUrl,origin),{method:req.method,headers,body:req.body?.length?req.body:undefined});
    const result:Response=await domain.fetch(request,{...process.env,BUCKET:storage,LOCAL_DEV:origin.startsWith('http://localhost:')},{waitUntil(task:Promise<unknown>){void task.catch(()=>{});}});
    result.headers.forEach((value,key)=>{if(key!=='set-cookie')res.setHeader(key,value)});
    const cookies=result.headers.getSetCookie();
    if(cookies.length)res.setHeader('Set-Cookie',cookies);
    res.status(result.status).end(Buffer.from(await result.arrayBuffer()));
  }
}
@Module({controllers:[CampusController]})
class CampusModule {}
const app=await NestFactory.create(CampusModule,{bodyParser:false});
app.use('/api',express.raw({type:()=>true,limit:'11mb'}));
const nextHandler=frontend.getRequestHandler();
app.use((req:HttpRequest,res:HttpResponse,pass:()=>void)=>req.path.startsWith('/api/')?pass():nextHandler(req,res));
await app.listen(Number(process.env.PORT||3000));
