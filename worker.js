import fs from "node:fs/promises";
import { parentPort, workerData } from "node:worker_threads";
import { Web3 } from "web3";
import crypto from "crypto";

const web3 = new Web3();

const OUTPUT = "./output/hasil.txt";

await fs.mkdir("./output", { recursive: true });

function saveResults(results) {
  if (results == 0) return Promise.resolve();

  return fs.appendFile(
    OUTPUT,
    results + "\n"
  );
}

const RPC = [
  
  "https://bsc.blockrazor.xyz",
  "https://rpc-bsc.48.club",
  "https://bsc.rpc.blxrbdn.com",
  "https://0.48.club",
  "https://bnb-mainnet.g.alchemy.com/public",
  "https://bsc-dataseed3.bnbchain.org",
  "https://bsc-dataseed2.bnbchain.org",
  "https://bsc-dataseed4.bnbchain.org",
  "https://bsc-dataseed-public.bnbchain.org",
  "https://bsc-rpc.publicnode.com",
  "https://bsc-mainnet.public.blastapi.io"

];

let TOTALL_WORKER = 0;
let TOTON_WORKER = 0;
let TOTFAIL_WORKER = 0;
let ON_WORKER = 0;
let FAIL_WORKER = 0;

let rpcIndex = 0;
const JML = workerData.workerBatch;
const WID = workerData.workerId;
const WEID = workerData.workerEId;
let NUM = workerData.workerIndex;


const SplitBatch = Math.floor(JML / 10);

const web3A = [];
for (let i = 0; i < RPC.length; i++) {
	const web = new Web3(new Web3.providers.HttpProvider(RPC[i]));
	web3A.push(web);
}

function getAddress(privateKey) {
  return web3.eth.accounts.privateKeyToAccount('0x' +  privateKey).address; 
}

function checksumAddress(address) {
  return web3.utils.toChecksumAddress(address); 
}

async function getBalance(address, key){
	let hslBal = -1;
	TOTALL_WORKER++;
	try{
		const balanceWei = await web3A[rpcIndex].eth.getBalance(address);
		const balanceBNB = web3A[rpcIndex].utils.fromWei(balanceWei, "ether");

		TOTON_WORKER++;
		ON_WORKER++;

		hslBal = balanceBNB;

		if(balanceBNB > 0){

			const rslt = address + "," + key + "," + balanceBNB;

			await saveResults(rslt);

			parentPort.postMessage({
				type: "postBalance",
				address : address,
				balance : balanceBNB,
				key: key
			});
		}	
		

	} catch (e){
      TOTFAIL_WORKER++
	  FAIL_WORKER++;
      rpcIndex++;
      if(rpcIndex >= web3A.length){
        rpcIndex = 0;
      }

	}
	
    return hslBal;
}


function brainwallet(passphrase){
	
	const privateKey = crypto
		.createHash("sha256")
		.update(passphrase, "utf8")
		.digest();
		
	const privateKeyHex = privateKey.toString("hex");
	
	const addr = getAddress(privateKeyHex);
	
	return {
		phrase : passphrase,
		privateKey : privateKeyHex,
		address : addr
	};
}


const MASK = (1n << 256n) - 1n;

const C = [
    0x9E3779B97F4A7C15D1B54A32D192ED03A24BAED4963EE407F4A7C159E3779B9n,
    0xD6E8FEB86659FD93A5A3564E27F8862B94D049BB133111EBBF58476D1CE4E5B9n,
    0xA0761D6478BD642FE7037ED1A0B428DB8EBC6AF09C88C6E3589965CC75374CC3n
];

function bigintToHex64(value) {
    let x = BigInt('0x' + value);

    if (x < 0n || x > MASK) {
        throw new RangeError("Input harus berada dalam rentang 0 sampai 2^256 - 1");
    }

    // 8 putaran transformasi nonlinear
    for (let r = 0; r < 8; r++) {

        // XOR dengan pergeseran kanan
        x ^= x >> BigInt(29 + (r * 17) % 113);

        // Perkalian modular
        x = (x * C[r % 3]) & MASK;

        // XOR dengan pergeseran kiri
        x ^= (x << BigInt(37 + (r * 13) % 107)) & MASK;

        // Penambahan konstanta
        x = (x + C[(r + 1) % 3]) & MASK;

        // Rotasi bit 256-bit
        const k = BigInt(53 + (r * 19) % 173);

        x = ((x << k) | (x >> (256n - k))) & MASK;
    }

    return x.toString(16).padStart(64, "0").slice(-64);
}


function randomFunction(n){

	NUM = NUM + BigInt('0x1');;
  //const teks = WEID.toString(16) + WID.toString(16) + NUM.toString(16).padStart(6,'0');
	const teks = '0x' + WEID.toString(16) + WID.toString(16) + NUM.toString(16).padStart(38,'0');
	//const checksumAddress = Web3.utils.toChecksumAddress(teks);
	const wallet = brainwallet(checksumAddress(teks));
	//const teks = WEID.toString(16) + WID.toString(16) + NUM.toString(16).padStart(62, '0');
	
	const key = bigintToHex64(wallet.privateKey);
	
	return key.padStart(64, '0').slice(-64);

}

function randomkey(bytes = 32){
	
	const gen = crypto.randomBytes(bytes);
	
	return gen.toString('hex');

}

function generateBatch(){
  let batch = [];
  for (let i=0; i < JML; i++){
		batch.push(randomFunction(WID));
  }
  return batch;
}


async function processBatch() {
  let results = [];

  const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));
  
  const keys = generateBatch();

	for (const privateKey of keys) {

			  const address = getAddress(privateKey);
			  let balance = -1;
	 
			  while (balance < 0) {
					try {
						  balance = await getBalance(address, privateKey);

						  if(balance < 0){
							  await delay(1000);
						  } else {
							  break;
						  }

					} catch (error) {

					}
				
			  }
		  
			  if(balance > 0){
				  
				results.push(
					{
						addr : address,
						bal : balance,
						key : privateKey
					}
				); 
			  }
      
			  if(ON_WORKER % SplitBatch == 0){
 
				  parentPort.postMessage({
					type: "progress",
					workerId: workerData.workerId,
					checked: ON_WORKER,
					fail: FAIL_WORKER,
					toton: TOTON_WORKER,			
					totfail: TOTFAIL_WORKER,
					totall: TOTALL_WORKER,
					res: results
				  });
				  
				  results = [];
				  
			  }

  
	}
	
	parentPort.postMessage({
		type: "postWorker",
		id: WEID,
		wid: WID,
		num: NUM
	});
  

	parentPort.postMessage({
		type: "complete",
		workerId: workerData.workerId,
		checked: ON_WORKER,
		fail: FAIL_WORKER,
		toton: TOTON_WORKER,			
		totfail: TOTFAIL_WORKER,
		totall: TOTALL_WORKER,
		res: results
	});
	  
	results = [];
  
}

parentPort.on("message", async message => {
  if (message.type === "batch") {
	ON_WORKER = 0;
	FAIL_WORKER = 0;
    await processBatch();
  }
});