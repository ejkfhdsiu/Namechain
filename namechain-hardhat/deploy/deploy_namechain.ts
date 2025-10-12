import { DeployFunction } from "hardhat-deploy/types";
import { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy, log } = hre.deployments;

  const treasury = deployer;

  const d = await deploy("NameChainRegistry", {
    from: deployer,
    args: [treasury],
    log: true,
  });

  log(`NameChainRegistry deployed at ${d.address}`);
};

export default func;
func.id = "deploy_namechain_registry";
func.tags = ["NameChainRegistry"];

