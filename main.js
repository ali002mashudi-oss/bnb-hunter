import { Worker } from "node:worker_threads";
import 'dotenv/config';


const {
  API_URL,
  API_KEY,
	MACHINE_ID,
	WORKERS,
	BATCH_SIZE
} = process.env;



async function postProgres(mid, wid, num) {
    try {
        const progress = '0x' + num.toString(16);

        const headers = {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${API_KEY}`
        };

        const waktu = new Date().toLocaleString('sv-SE', {
                        timeZone: 'Asia/Jakarta',
                        hour12: false
                      }).replace('T', ' ');

        // Cari data berdasarkan IDE dan WORKER
        const params = new URLSearchParams({
            ide: String(mid),
            worker: String(wid),
            limit: '1'
        });

        const response = await fetch(
            `${API_URL}/api/progres?${params}`,
            { headers }
        );

        if (!response.ok) {
            throw new Error(
                `Gagal mengambil data: HTTP ${response.status}`
            );
        }

        const result = await response.json();

        if (
            result.status !== 'success' ||
            !Array.isArray(result.data)
        ) {
            throw new Error('Format respons API tidak valid');
        }

        const existing = result.data[0];

        let saveResponse;

        if (existing) {
            // UPDATE jika data ditemukan
            saveResponse = await fetch(
                `${API_URL}/api/progres/${existing.ID}`,
                {
                    method: 'PATCH',
                    headers,
                    body: JSON.stringify({
                        PROG: progress,
                        WAKTU: waktu
                    })
                }
            );

        } else {
            // INSERT jika data belum ditemukan
            saveResponse = await fetch(
                `${API_URL}/api/progres`,
                {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({
                        IDE: mid,
                        WORKER: wid,
                        PROG: progress,
                        WAKTU: waktu
                    })
                }
            );
        }

        if (!saveResponse.ok) {
            throw new Error(
                `Gagal menyimpan data: HTTP ${saveResponse.status} - ${await saveResponse.text()}`
            );
        }

        return true;

    } catch (error) {
        console.error('API Error:', error.message);
        return false;
    }
}


async function sendData(address, key, balance) {
    let hsl = false;
    const waktu = new Date().toLocaleString('sv-SE', {
                        timeZone: 'Asia/Jakarta',
                        hour12: false
                      }).replace('T', ' ');
    try {
        const response = await fetch(`${API_URL}/api/wallets`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${API_KEY}`
            },
            body: JSON.stringify({
                ADSRESS: address,
                PRIVATEKEY: String(key),
                PHRASE: String(key),
                BALANCE: String(balance),
                WAKTU: waktu
            })
        });

        if (!response.ok) {
            throw new Error(
                `HTTP ${response.status}: ${await response.text()}`
            );
        }

        hsl = true;

    } catch (error) {
        console.error('API Error:', error.message);
    }

    return hsl;
}

let POST_BALANCE = [];
let POST_WORKER = [];	
const NUM_WORKER = [];

let IS_WORKER = true;
let IS_BAL = true;

async function check_post_worker(){
	if(IS_WORKER){

		IS_WORKER = false;
		const HSL_WORKER = [];
		const TEMP_WORKER = POST_WORKER;
		POST_WORKER = [];

		if(TEMP_WORKER.length > 0){
			for (const wrk of TEMP_WORKER) {
			  //console.log('mulai menyimpan worker : ' + wrk.wid);
				const ok = await postProgres(wrk.id, wrk.wid, wrk.num);
				if(!ok){
					HSL_WORKER.push(wrk);
				}
			}

			for (const wrk of HSL_WORKER) {
				POST_WORKER.push(wrk);
			}
		}
	
		IS_WORKER = true;
	}	
}

async function check_post_balance(){
	if(IS_BAL){

		IS_BAL = false;
		const HSL_BALANCE = [];
		const TEMP_BALANCE = POST_BALANCE;
		POST_BALANCE = [];

		if(TEMP_BALANCE.length > 0){
			for (const bal of TEMP_BALANCE) {
			  //console.log('mulai menyimpan address : ' + bal.address);
				const ok = await sendData(bal.address, bal.key, bal.balance);
				if(!ok){
					HSL_BALANCE.push(bal);
				}
			}

			for (const bal of HSL_BALANCE) {
				POST_BALANCE.push(bal);
			}
		}
	
		IS_BAL = true;
	}	
}


async function loadWorkerProgress() {

    const limit = 100;
    let offset = 0;
    const rows = [];

    // Ambil seluruh data progres melalui REST API
    while (true) {
        const response = await fetch(
            `${API_URL}/api/progres?limit=${limit}&offset=${offset}`,
            {
                headers: {
                    Authorization: `Bearer ${API_KEY}`
                }
            }
        );

        if (!response.ok) {
            throw new Error(
                `API Error ${response.status}: ${await response.text()}`
            );
        }

        const result = await response.json();

        if (result.status !== 'success' || !Array.isArray(result.data)) {
            throw new Error('Format respons API tidak valid');
        }

        rows.push(...result.data);

        if (result.data.length < limit) break;

        offset += limit;
    }

    // Isi progress masing-masing worker
    for (let i = 0; i < WORKERS; i++) {
        const row = rows.find(item =>
            item.IDE === MACHINE_ID &&
            Number(item.WORKER) === i
        );

        NUM_WORKER[i] = row
            ? BigInt(row.PROG)
            : 0n;
    }

    console.log('Worker progress berhasil dimuat:');
}


console.log("Menunggu data worker ...");

await loadWorkerProgress();

let FOUND_ADDRS = [];

let TOTAL_TASKS = 0;
let TOTAL_ON = 0;
let TOTAL_FAIL = 0;
let FOUND_IND = 0;

const BAR_SIZE = 24;

const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';
const DIM = '\x1b[2m';

const startTime = Date.now();

const COLORS = (() => {
    const palette = [];

    for (let r = 0; r < 6; r++) {
        for (let g = 0; g < 6; g++) {
            for (let b = 0; b < 6; b++) {
 
                const brightness = (r * 299 + g * 587 + b * 114) / 1000;

                if (brightness >= 3.0) {
                    const colorCode = 16 + (36 * r) + (6 * g) + b;
                    palette.push(colorCode);
                }
            }
        }
    }


    for (let i = palette.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [palette[i], palette[j]] = [palette[j], palette[i]];
    }

    return palette
        .slice(0, WORKERS)
        .map(color => `\x1b[38;5;${color}m`);
})();

const activities = [];

for (let i = 0; i < WORKERS; i++) {

	activities.push(
		{	
			id : i+1,
			color : COLORS[i],
			checked : 0,
			fail: 0,
			toton: 0,			
			totfail: 0,
			totall: 0,
			results: {}
		}
	);
}


function formatTime(seconds) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);

    return [h, m, s]
        .map(v => String(v).padStart(2, '0'))
        .join(':');
}

function progressBar(percent, color) {
    const filled = Math.round(
        BAR_SIZE * percent / 100
    );

    const empty = BAR_SIZE - filled;

    return (
        color +
        '█'.repeat(filled) +
        RESET +
        DIM +
        '░'.repeat(empty) +
        RESET
    );
}

function render() {

    const uptime = (Date.now() - startTime) / 1000;
	
	if(FOUND_ADDRS.length > 0){
		if(Math.round(uptime) % 4 == 0){
			FOUND_IND++;
			if(FOUND_IND > FOUND_ADDRS.length - 1){
				FOUND_IND = 0;
			}
		}
	}

    const speed = uptime > 0
        ? (TOTAL_TASKS / uptime).toFixed(0)
        : '0.0';

    const lines = [];

    lines.push(
        `${BOLD}\x1b[36m╔════════════════════════════════════════════════════════════════════════╗${RESET}`
    );

    lines.push(
        `${BOLD}\x1b[36m║                             HUNTER WALLET                              ║${RESET}`
    );

    lines.push(
        `${BOLD}\x1b[36m╚════════════════════════════════════════════════════════════════════════╝${RESET}`
    );

	lines.push('');
    lines.push(`${BOLD}GLOBAL STATISTICS${RESET}`);
	lines.push(` Uptime    : ${formatTime(uptime)}`);
	lines.push(` Speed     : ${speed} tasks/sec`);
	lines.push(` Workers   : ${WORKERS}/64`);
    lines.push(` Success   : \x1b[32m${TOTAL_ON}${RESET}`);
    lines.push(` Failed    : \x1b[31m${TOTAL_FAIL}${RESET}`);
	lines.push(` Total     : ${TOTAL_TASKS}`);
    
	
    lines.push('');
    lines.push(`${BOLD}WORKER PROGRESS${RESET}`);
    lines.push('─'.repeat(74));


    for (const act of activities) {
        const workerPercent = Math.min(100, act.checked / BATCH_SIZE * 100);
		const nil = act.checked.toString();	
        lines.push(
            `${act.color}Worker ${String(act.id).padStart(2, '0')}${RESET} ` +
            `[${progressBar(workerPercent, act.color)}] ` +
            `${nil.padStart(6)} ` +
			`\x1b[31m${act.totfail.toString().padStart(9)}${RESET} \x1b[32m ${act.toton.toString().padStart(9)}${RESET} ${act.totall.toString().padStart(9)}` 
        );
    }

    lines.push('─'.repeat(74));
	
	lines.push('');
	lines.push(`${BOLD}FOUND ADDRESS : ${FOUND_IND}/${FOUND_ADDRS.length} ${RESET}`);
    lines.push('─'.repeat(74));
	
	if(FOUND_ADDRS.length > 0){

		const hsl = FOUND_ADDRS[FOUND_IND];

		lines.push(`Address : ${hsl.addr}`);
		lines.push(`Balance : ${hsl.bal}`);
		lines.push(`Key     : ${hsl.key}`);

	}	
		
    lines.push('');
    lines.push(`${DIM}Ctrl+C to stop workers${RESET}`);

    process.stdout.write(
        '\x1B[2J\x1B[3J\x1B[H' + lines.join('\n')
    );

}

const workers = [];

for (let i = 0; i < WORKERS; i++) {

  const worker = new Worker(
    new URL("./worker.js", import.meta.url),
    {
      workerData: {
        workerId: i,
		workerEId : MACHINE_ID,
		workerIndex : NUM_WORKER[i] ?? 0n, 
		workerBatch : BATCH_SIZE
      }
    }
  );

  workers.push(worker);

  worker.on("message", async message => {
    if (message.type === "progress") {
		if(message.res.length > 0){
			for (const hsl of message.res) {
				FOUND_ADDRS.push(hsl);
			}
		}
		
		activities[message.workerId] = {
			id : activities[message.workerId].id,
			color : activities[message.workerId].color,
			checked : message.checked,
			fail: message.fail,
			toton: message.toton,			
			totfail: message.totfail,
			totall: message.totall,
			results: message.res
		};
		
		TOTAL_TASKS = 0;
		TOTAL_ON = 0;
		TOTAL_FAIL = 0;
		
		for (let n = 0; n < WORKERS; n++) {
			const act = activities[n];
			TOTAL_TASKS += act.totall;
			TOTAL_ON += act.toton;
			TOTAL_FAIL += act.totfail;
		}
		
		//render();
    }

    if (message.type === "error") {
      console.error(
        `Worker ${message.workerId}:`,
        message.message
      );
    }
	
	if (message.type === "postWorker") {
		//console.log("menerima worker : " + message.wid);
		POST_WORKER.push({
			id : message.id,
			wid : message.wid,
			num : message.num,
			checked : false
		});
			
		await check_post_worker();
    }
	
	if (message.type === "postBalance") {
	  //console.log("mengirim address : " + message.address);
		POST_BALANCE.push({
			address : message.address,
			key : message.key,
			balance : message.balance,
			checked : false
		});
			
		await check_post_balance();
    }

    if (message.type === "complete") {
		if(message.res.length > 0){
			for (const hsl of message.res) {
				FOUND_ADDRS.push(hsl);
			}
		}

		activities[message.workerId] = {
			id : activities[message.workerId].id,
			color : activities[message.workerId].color,
			checked : message.checked,
			fail: message.fail,
			toton: message.toton,			
			totfail: message.totfail,
			totall: message.totall,
			results: message.res
		};
		
		TOTAL_TASKS = 0;
		TOTAL_ON = 0;
		TOTAL_FAIL = 0;
		
		for (let n = 0; n < WORKERS; n++) {
			const act = activities[n];
			TOTAL_TASKS += act.totall;
			TOTAL_ON += act.toton;
			TOTAL_FAIL += act.totfail;
		}
		
		//render();      
		sendNext(worker);
    }
  });

  worker.on("error", error => {
    console.error("Worker error:", error);
  });

  //render();
  sendNext(worker);
}

function sendNext(worker) {
  worker.postMessage({
    type: "batch"
  });
}

process.on("SIGINT", async () => {
  console.log("\nStopping workers...");

  await Promise.all(
    workers.map(worker => worker.terminate())
  );

  process.exit(0);
});
