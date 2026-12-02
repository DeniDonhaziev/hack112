export default {
  experimental: {cpus:1},
  async redirects() {
    return [{
      source:'/download/campus-platform-source.zip',
      destination:'https://github.com/DeniDonhaziev/hack112/archive/refs/heads/main.zip',
      permanent:false
    }];
  }
};
