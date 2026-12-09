const ADDR = '0x6a3c4e2b9f1d7a8c5e0b3f2a1d9c8e7b6a5f4e3d';
module.exports = {
  useAccount: () => ({ address: ADDR, isConnected: true, status: 'connected', chainId: 1 }),
  useSignTypedData: () => ({ signTypedDataAsync: async () => '0x' }),
  useChainId: () => 1, useBalance: () => ({ data: undefined }), useReadContract: () => ({ data: undefined }),
  useWriteContract: () => ({ writeContractAsync: async () => '0x' }), useSwitchChain: () => ({ switchChainAsync: async () => {} }),
  usePublicClient: () => undefined, useWalletClient: () => ({ data: undefined }), useConfig: () => ({}), useDisconnect: () => ({ disconnect() {} }),
  useWaitForTransactionReceipt: () => ({}), WagmiProvider: ({ children }) => children, createConfig: () => ({}), http: () => ({}),
};
