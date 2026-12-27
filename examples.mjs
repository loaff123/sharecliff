import city from './amsterdam.json' with {type:'json'}
// A constructed example where adjacent observations can agree and
// still hide a budget at which a different project wins.
const unit={
  lo:0,hi:200,
  projects:['Reading room','Tool library','Bike racks','Shade trees'].map((name,i)=>({name,cost:[32,45,37,19][i]})),
  groups:[
    {count:3,approve:[0,2,3]},{count:2,approve:[3]},{count:1,approve:[2,3]},
    {count:8,approve:[1]},{count:14,approve:[0,1,2,3]}
  ]
}
const tie={
  lo:0,hi:100,projects:[{name:'North garden',cost:25},{name:'South garden',cost:25},{name:'Seed exchange',cost:10}],
  groups:[{count:4,approve:[0,1]},{count:2,approve:[0,2]},{count:2,approve:[1,2]}]
}
export const examples=[{model:city,budget:70669},{model:unit,budget:129},{model:tie,budget:40}]
