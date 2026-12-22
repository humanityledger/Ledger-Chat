/**
 * Deploys LedgerChatGifts and opens its five series (docs/gifts/README.md). Only the operator runs it.
 *
 *   GIFTS_OWNER=0x… GIFTS_TREASURY=0x… npx hardhat run scripts/gifts/deploy.cjs --network baseSepolia
 *
 * It refuses Base mainnet: that needs the external audit first, and a decision of the operator that is not a script's.
 */
const hre = require('hardhat');

const USDC = { 84532: '0x036CbD53842c5426634e7929541eC2318f3dCF7e' };

async function main() {
  const { chainId } = await hre.ethers.provider.getNetwork(), usdc = USDC[Number(chainId)], owner = process.env.GIFTS_OWNER, treasury = process.env.GIFTS_TREASURY;
  if (!usdc) throw new Error(`This script does not deploy on chain ${chainId}.`);
  if (!hre.ethers.isAddress(owner ?? '') || !hre.ethers.isAddress(treasury ?? '')) throw new Error('Set GIFTS_OWNER and GIFTS_TREASURY.');
  const [deployer] = await hre.ethers.getSigners(), { GIFTS, BACKDROPS, SYMBOLS } = require('../../lib/gifts/catalogue.ts');
  const token = new hre.ethers.Contract(usdc, ['function decimals() view returns (uint8)', 'function symbol() view returns (string)'], hre.ethers.provider);
  if (Number(await token.decimals()) !== 6) throw new Error('That is not the USDC this contract expects.');
  console.log(`Network ${chainId}, paid in ${await token.symbol()}, from ${deployer.address}`);
  // The deployer opens the series and then hands the contract over; the owner has to accept it.
  const gifts = await (await hre.ethers.getContractFactory('LedgerChatGifts')).deploy(usdc, deployer.address, treasury, 'https://ledgerchat.org/api/gifts/meta/');
  await gifts.waitForDeployment();
  for (const g of GIFTS) await (await gifts.openSeries(BACKDROPS.length, SYMBOLS.length, g.finishes.map((f) => ({ price: f.price, cap: f.cap })))).wait();
  if (owner.toLowerCase() !== deployer.address.toLowerCase()) await (await gifts.transferOwnership(owner)).wait();
  console.log(`contract: ${await gifts.getAddress()}\nowner to accept: ${owner}\ntreasury: ${treasury}`);
}
main().catch((e) => { console.error(e.message); process.exitCode = 1; });
