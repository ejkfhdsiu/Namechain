import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { resolve, join, basename } from "path";
import { execSync } from "child_process";

const CONTRACT_NAME = "NameChainRegistry";
const hardhatDirRel = "../namechain-hardhat";
const outdir = resolve("./abi");

if (!existsSync(outdir)) mkdirSync(outdir);

const hardhatDir = resolve(hardhatDirRel);
const deploymentsDir = join(hardhatDir, "deployments");
const line = "\n===================================================================\n";

function deployOnLocalhostIfNeeded() {
  if (process.platform === "win32") return;
  try {
    execSync(`npx hardhat deploy --network localhost`, { cwd: hardhatDir, stdio: "inherit" });
  } catch (e) {
    console.error(`${line}Localhost deploy failed: ${e}${line}`);
  }
}

function readDeployment(chainName, chainId, optional) {
  const dir = join(deploymentsDir, chainName);
  if (!existsSync(dir) && chainId === 31337) deployOnLocalhostIfNeeded();
  if (!existsSync(dir)) {
    console.error(`${line}Missing ${dir}. Run hardhat deploy for ${chainName}.${line}`);
    if (!optional) process.exit(1);
    return undefined;
  }
  const json = readFileSync(join(dir, `${CONTRACT_NAME}.json`), "utf-8");
  const obj = JSON.parse(json);
  obj.chainId = chainId;
  return obj;
}

const localhost = readDeployment("localhost", 31337, false);
let sepolia = readDeployment("sepolia", 11155111, true);
if (!sepolia) {
  sepolia = { abi: localhost.abi, address: "0x0000000000000000000000000000000000000000" };
}

if (localhost && sepolia) {
  if (JSON.stringify(localhost.abi) !== JSON.stringify(sepolia.abi)) {
    console.error(`${line}ABI mismatch between localhost and sepolia.${line}`);
    process.exit(1);
  }
}

const tsAbi = `
export const ${CONTRACT_NAME}ABI = ${JSON.stringify({ abi: localhost.abi }, null, 2)} as const;
`;
const tsAddresses = `
export const ${CONTRACT_NAME}Addresses = {
  "11155111": { address: "${sepolia.address}", chainId: 11155111, chainName: "sepolia" },
  "31337": { address: "${localhost.address}", chainId: 31337, chainName: "hardhat" },
} as const;
`;

writeFileSync(join(outdir, `${CONTRACT_NAME}ABI.ts`), tsAbi, "utf-8");
writeFileSync(join(outdir, `${CONTRACT_NAME}Addresses.ts`), tsAddresses, "utf-8");
console.log(`Generated ${join(outdir, `${CONTRACT_NAME}ABI.ts`)}`);
console.log(`Generated ${join(outdir, `${CONTRACT_NAME}Addresses.ts`)}`);



