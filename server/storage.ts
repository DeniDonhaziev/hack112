import {Pool} from 'pg';
import {randomUUID} from 'node:crypto';

export class PostgresStorage {
  constructor(private readonly pool:Pool) {}
  async initialize() {
    await this.pool.query('CREATE TABLE IF NOT EXISTS campus_records (key text PRIMARY KEY, value bytea NOT NULL, etag uuid NOT NULL)');
  }
  async get(key:string) {
    const {rows:[row]} = await this.pool.query('SELECT value, etag FROM campus_records WHERE key=$1',[key]);
    if (!row) return null;
    const value: Buffer = row.value;
    return {etag:row.etag, json:async()=>JSON.parse(value.toString()),arrayBuffer:async()=>Uint8Array.from(value).buffer};
  }
  async put(key:string, value:string|Uint8Array|ArrayBuffer, options:{onlyIf?:Headers|{etagMatches:string}}={}) {
    const params=[key,Buffer.from(typeof value==='string'?new TextEncoder().encode(value):new Uint8Array(value)),randomUUID()];
    const condition=options.onlyIf;
    let sql='INSERT INTO campus_records(key,value,etag) VALUES ($1,$2,$3)';
    if (condition instanceof Headers) sql+=' ON CONFLICT DO NOTHING';
    else if (condition) {
      sql='UPDATE campus_records SET value=$2,etag=$3 WHERE key=$1 AND etag=$4';
      params.push(condition.etagMatches);
    } else sql+=' ON CONFLICT(key) DO UPDATE SET value=excluded.value,etag=excluded.etag';
    const result=await this.pool.query(sql,params);
    return result.rowCount?{etag:params[2]}:null;
  }
  async delete(key:string) { await this.pool.query('DELETE FROM campus_records WHERE key=$1',[key]); }
  async list({prefix='',cursor='',limit=1000}={}) {
    const {rows}=await this.pool.query('SELECT key FROM campus_records WHERE starts_with(key,$1) AND key>$2 ORDER BY key LIMIT $3',[prefix,cursor,limit+1]);
    const objects=rows.slice(0,limit);
    return {objects,truncated:rows.length>limit,cursor:objects.at(-1)?.key};
  }
}
