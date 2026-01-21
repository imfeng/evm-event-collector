// Import your ABIs here
// Example:
// import * as RiverPointConverterAbi from '../abi/RiverPointConverter.abi.json';
// import * as RiverPointConverterV2Abi from '../abi/RiverPointConverterV2.abi.json';

export enum ContractType {
  Custom = 'Custom',
  RiverPointConverter = 'RiverPointConverter',
  RiverPointConverterV2 = 'RiverPointConverterV2',
}

export interface EventContractConfig {
  chainId: number;
  type: ContractType;
  name: string;
  contractAddress?: `0x${string}`;
  contractAddressList?: `0x${string}`[];
  startBlock: number;
  abi: any;
}

export const ContractConfigs: EventContractConfig[] = [
  // Example config:
  // {
  //   chainId: 56,
  //   type: ContractType.RiverPointConverter,
  //   name: 'RiverPointConverter',
  //   contractAddress: '0x66a828E8180caad4AfFd5E068EE502d6911786A5',
  //   startBlock: 61920419,
  //   abi: RiverPointConverterAbi,
  // },
];
