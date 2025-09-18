const mqtt = require("mqtt");
const { exec } = require('child_process');
const { spawn } = require("child_process");

const fs = require("fs");
const dockerInfo = require("./dockerinfo.json");

// 컨테이너들을 관리할 객체
let containers = new Map();

const host = "mqtt://221.133.48.193";
//const host = "mqtt://192.168.0.24";

const options = {
  host: '192.168.5.10',
  //host: '221.133.48.193',
  //host: '192.168.0.24',
  port: 1883,
  protocol: 'mqtt',
  username:"virtualSensor",
  password:"v$fw@sv6342",
};

const args = process.argv;
let mode = "default";
if(args.length >= 3){
    mode = args[2];
}

let chkTemp = false;
let chkHumi = false;
let ChkAmm = false;

const init = () => {
    const client = mqtt.connect(options);
    //mqtt가 연결되면 실행
    client.on('connect', () => {
        //mqtt가 연결되어있는지 확인
        console.log("MQTT Brocker Connection State : ", client.connected);
        //topic 구독
        client.subscribe('/oneM2M/req/Mobius2/eventData/SVSUpdateEvt/json'); //topic 구독        
        client.subscribe('update/json'); //topic 구독
        //구독해놓은 메시지가 들어오면 실행
        client.on("message", (topic, message) => {
            if(topic == "update/json"){
                const data = JSON.parse(message);
                
                const imageIdentifierName = data.imageIdentifierName;
                const imageTag = data.imageTag;

                 let cmd = `docker pull ${imageIdentifierName}:${imageTag}`;
                dockerCommand(cmd);
            }else{                
                const data = JSON.parse(message);

                if(data.hasOwnProperty('pc')) {
                    if(data.pc.hasOwnProperty('m2m:sgn')) {
                        if(data.pc['m2m:sgn'].hasOwnProperty('nev')) {                    
                            if(data.pc['m2m:sgn'].nev.hasOwnProperty('rep')) {
                                if(data.pc['m2m:sgn'].nev.rep.hasOwnProperty('m2m:cin')) {                              
                                    if(data.pc['m2m:sgn'].nev.rep['m2m:cin'].hasOwnProperty('con')) {                                                
                                        if(data.pc['m2m:sgn'].nev.rep['m2m:cin'].con.hasOwnProperty('updateInfo')) {
                                            const updateInfo = data.pc['m2m:sgn'].nev.rep['m2m:cin'].con.updateInfo;
                                            
                                            const imageTag = updateInfo.imageTag;
                                            const newImageTag = updateInfo.newImageTag;
                                            //const imageType = updateInfo.type;
                                            let imageType = '';
                                            const imageIdentifierName = updateInfo.imageIdentifierName;

                                            // 데이터 검색
                                            if(imageIdentifierName.includes('temperature')){
                                                imageType = 'temperature';
                                            }else if(imageIdentifierName.includes('humidity')){
                                                imageType = 'humidity';
                                            }if(imageIdentifierName.includes('nh')){
                                                imageType = 'nh3';
                                            }

                                            console.log(updateInfo);

                                            if(imageType == 'temperature') { 
                                                if(chkTemp){
                                                    //let cmd = `docker stop ${imageType}`;
                                                    //dockerCommand(cmd);
                                                    stopContainer(imageType);
                                                }
                                                //cmd = `docker pull ${imageIdentifierName}:${newImageTag}`;
                                                //dockerCommand(cmd);  

                                                cmd = `./temperature.sh`;                                                
                                                SpawnCommand(cmd, imageIdentifierName, newImageTag);  
                                                
                                                chkTemp = true;      
                                                
                                                dockerInfo.temperature.imageIdentifierName = imageIdentifierName;
                                                dockerInfo.temperature.newImageTag = newImageTag;
                                            }else if(imageType == 'humidity') {
                                                if(chkHumi){
                                                     //let cmd = `docker stop ${imageType}`;
                                                    //dockerCommand(cmd);
                                                    stopContainer(imageType);
                                                }

                                                //cmd = `docker pull ${imageIdentifierName}:${newImageTag}`;
                                                //dockerCommand(cmd);  
                                                
                                                cmd = `./humidity.sh`;                                                
                                                SpawnCommand(cmd, imageIdentifierName, newImageTag);

                                                chkHumi = true;

                                                dockerInfo.humidity.imageIdentifierName = imageIdentifierName;
                                                dockerInfo.humidity.newImageTag = newImageTag;
                                            }else if(imageType == 'nh3') {
                                                if(ChkAmm){
                                                     //let cmd = `docker stop ${imageType}`;
                                                    //dockerCommand(cmd);
                                                    stopContainer(imageType);
                                                }

                                                //cmd = `docker pull ${imageIdentifierName}:${newImageTag}`;
                                                //dockerCommand(cmd);  

                                                cmd = `./nh3.sh`;
                                                SpawnCommand(cmd, imageIdentifierName, newImageTag);

                                                ChkAmm = true;

                                                dockerInfo.nh3.imageIdentifierName = imageIdentifierName;
                                                dockerInfo.nh3.newImageTag = newImageTag;
                                            }else{
                                                console.log(`[ERROR] docker image type Error.. ${imageIdentifierName}`);
                                            }

                                            // Last Docker Info Saave
                                            //console.log(`### Docker Info : ${JSON.stringify(dockerInfo)}`);
                                            fs.writeFile('./dockerinfo.json', JSON.stringify(dockerInfo), (err) => {
                                                console.log("dockerinfo Write Error.. : ", err);
                                            });
                                        }
                                    }   

                                }
                            }   
                        }
                    }
                }
            }
        })
    });

    client.on('reconnect', () => {
        console.log('### MQTT Brocer Reconnect...');
    });

    client.on('error', (error) => {
        console.log('### error : ' , error);
    });

    if(mode == "default"){
        console.log("-- Mode : ", mode);
        dockerImageRunSpawn();

        chkTemp = true;
        chkHumi = true;
        ChkAmm = true;
    }
}

const dockerImageRunExec = () => {
     const cmdArr = [
                    `./temperature.sh ${dockerInfo.temperature.imageIdentifierName} ${dockerInfo.temperature.newImageTag}`,
                    `./humidity.sh ${dockerInfo.humidity.imageIdentifierName} ${dockerInfo.humidity.newImageTag}`,
                    `./nh3.sh ${dockerInfo.nh3.imageIdentifierName} ${dockerInfo.nh3.newImageTag}`
                ];
    
    for(let i = 0; i < cmdArr.length; i++){               
        console.log(`Docker Cmmand : ${cmdArr[i]}`);
        exec(cmdArr[i], { maxBuffer: 1024 * 1024 }, (error, stdout, stderr) => {
            if (error) {
                console.error(`exec error: ${error}`);
                return;
            }
            console.log(`${stdout}`);
            console.error(`${stderr}`);
        });
    }
}

const dockerImageRunSpawn = () => {
     const cmdArr = [
                    {"path":`./temperature.sh`, "imageIdentifierName":dockerInfo.temperature.imageIdentifierName, "newImageTag":dockerInfo.temperature.newImageTag},
                    {"path":`./humidity.sh`, "imageIdentifierName":dockerInfo.humidity.imageIdentifierName, "newImageTag":dockerInfo.humidity.newImageTag},
                    {"path":`./nh3.sh`, "imageIdentifierName":dockerInfo.nh3.imageIdentifierName, "newImageTag":dockerInfo.nh3.newImageTag}
                ];
    
    for(let i = 0; i < cmdArr.length; i++){               
        console.log(`Docker Cmmand : ${cmdArr[i]}`);        
        SpawnCommand(cmdArr[i].path, cmdArr[i].imageIdentifierName, cmdArr[i].newImageTag);
    }

}

const dockerCommand = (cmd) => {
    console.log(`Docker Cmmand : ${cmd}`);
    exec(cmd, { maxBuffer: 1024 * 1024 }, (error, stdout, stderr) => {
        if (error) {
            console.error(`exec error: ${error}`);
            return;
        }
        console.log(`${stdout}`);
        console.error(`${stderr}`);
    });
}

const SpawnCommand = (cmd, name, ver) => {
    //console.log(`Docker Cmmand : ${cmd}`);
    const script = spawn("bash", [cmd, name, ver]);

    // stdout 로그
    script.stdout.on("data", (data) => {
    console.log(`${data}`);
    });

    // stderr 로그
    script.stderr.on("data", (data) => {
    console.error(`${data}`);
    });

    // 종료 이벤트
    script.on("close", (code) => {
    console.log(`스크립트 종료 (code: ${code})`);
    });
}

// 컨테이너 중지 함수
function stopContainer(name) {
  return new Promise((resolve, reject) => {
    const stop = spawn("docker", ["stop", name]);

    stop.stdout.on("data", (data) => {
      console.log(`[stop stdout]: ${data}`);
    });

    stop.stderr.on("data", (data) => {
      console.error(`[stop stderr]: ${data}`);
    });

    stop.on("close", (code) => {
      if (code === 0) {
        console.log(`✅ 컨테이너 ${name} 중지 완료`);
        resolve();
      } else {
        reject(new Error(`❌ docker stop 실패 (code: ${code})`));
      }
    });
  });
}

if (require.main === module) {
    init();
}
