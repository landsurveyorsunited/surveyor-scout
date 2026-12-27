// Deploy separately to a Cloudflare Worker with the cron in wrangler.toml.
// Set SITE_ORIGIN and MAINTENANCE_KEY as Worker secrets, never in project files.
export default {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil((async()=>{
      const origin=new URL(env.SITE_ORIGIN);
      if(origin.protocol!=='https:')throw new Error('SITE_ORIGIN must use HTTPS');
      const response=await fetch(new URL('/api/maintenance/run',origin),{
        method:'POST',
        // Websim reserves the Authorization header on /api, so the key travels in its own header.
        headers:{'x-scheduler-key':env.MAINTENANCE_KEY,'Content-Type':'application/json'},
        body:'{}',
      });
      if(!response.ok)throw new Error(`Maintenance failed (${response.status})`);
    })());
  },
};
