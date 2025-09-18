#!/bin/bash

image_name=virtualsensor/etri-temperature-barnv1
#image_name=pth0325/etri-elsys-temperature03
version=1.0
port=8020

if [[ -n "$1" ]]; then
	image_name=$1
fi

if [[ -n "$2" ]]; then
	version=$2
fi

if [[ -n "$3" ]]; then
	port=$3
fi

echo "-- ImageName : '$image_name'"
echo "-- Version : '$version'"
echo "-- Port : '$port'"

docker pull $image_name:$version

docker run --name temperature --rm -i --gpus all --ipc=host --ulimit memlock=-1 --ulimit stack=67108864 \
-v /nas/virtualSensor:/nas/virtualSensor \
-e mode=INF -e operationContainerId=333 \
-p $port:8020 \
$image_name:$version \
python /workspace/main.py


