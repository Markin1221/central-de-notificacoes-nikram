if (!process.env.CENTRAL_URL || !/^https:\/\//.test(process.env.CENTRAL_URL)) {
  console.error('\n✖ Defina CENTRAL_URL com o endereço https do seu servidor. Ex.: CENTRAL_URL=https://central.onrender.com pnpm -F mobile sync\n');
  process.exit(1);
}
