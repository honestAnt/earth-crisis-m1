import { obstacles, oceanCaches, ports, specs } from './game/ocean'
import { depotLadders, yardLadders } from './game/ladders'
import {
  outpost,
  tunnel,
  lookout,
  cabins,
  drops,
  dropColors,
  present,
  expanded,
  expandedCaches,
  towers,
  power,
  hub,
  north,
  south,
  switches,
} from './game/yard'
import { BatteryCharging, Flame, ThermometerSnowflake } from 'lucide-react'
import type { Hud } from './game/createGame'
import { caches, exit, generators, heatSeconds, radius } from './game/mission'

function ExpansionMap({ data }: { data: Hud }) {
  const sites =
    data.operation === 'wind'
      ? [...towers, power]
      : data.operation === 'coolant'
        ? [...switches, hub]
        : [hub]
  return (
    <svg viewBox="-86 -81 172 162" className="plan large-plan" aria-label="实时区域地图">
      <rect x="-81" y="-76" width="162" height="152" fill="#142b3b" />
      {outpost
        .filter((b) => b.kind !== 'roof' && present(b, data.integrity, data.closed))
        .map(({ shape: [x, , z, w, , d], kind, id, hp }) => (
          <rect
            key={id}
            x={x - w / 2}
            y={z - d / 2}
            width={w}
            height={d}
            fill={kind === 'door' ? '#ff3c53' : hp ? '#88eaff' : '#506678'}
          />
        ))}
      <path
        d={`M${tunnel.x} ${tunnel.north - 10} V${tunnel.south + 10}`}
        stroke="#ffc05b"
        strokeDasharray="2 1"
        strokeWidth="1.5"
      />
      {cabins.map((c) => (
        <text key={c.x} x={c.x} y={c.z - 7} textAnchor="middle">
          营房
        </text>
      ))}
      <text x={tunnel.x + 2} y="-13">
        地道
      </text>
      <text x={lookout.x + 4} y={lookout.z + 2}>
        瞭望塔
      </text>
      {yardLadders.map((l) => (
        <rect key={l.x} x={l.x - 1} y={l.z} width="2" height="1.5" fill="#ffb41f" />
      ))}
      {drops.map(
        (d, i) =>
          !data.taken[i] && (
            <path
              key={i}
              d="M0 -2.6L2.3 0 0 2.6 -2.3 0Z"
              fill={dropColors[d.kind]}
              transform={`translate(${d.x} ${d.z})`}
            />
          ),
      )}
      {[north, south].map((p, i) => (
        <text key={i} x={p.x} y={p.z} textAnchor="middle">
          {i ? '撤离 A' : '撤离 B'}
        </text>
      ))}
      {expandedCaches.map((p, i) => (
        <rect
          key={i}
          x={p.x - 2}
          y={p.z - 2}
          width="4"
          height="4"
          fill={data.stocked[i] ? '#5edfff' : '#465d70'}
        />
      ))}
      {sites.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.z} r="2" fill={data.online[i] ? '#55ff9e' : 'white'} />
      ))}
      {data.bots.map((b, i) => (
        <g
          key={i}
          transform={`translate(${b.x} ${b.z})`}
          fill={b.synced ? '#45ffae' : '#ff546e'}
          stroke="#102233"
          strokeWidth=".35"
        >
          {b.kind === 'fighter' ? (
            <path d="M0 -3L3 2 0 1 -3 2Z" />
          ) : b.kind === 'turret' ? (
            <rect x="-2" y="-2" width="4" height="4" />
          ) : b.kind === 'drone' ? (
            <path d="M-3 -1.8L0 0 3 -1.8V1.8L0 0 -3 1.8Z" />
          ) : (
            <circle r="1.6" />
          )}
        </g>
      ))}
      <circle cx={data.goal.x} cy={data.goal.z} r="5" fill="none" stroke="#48ffae" />
      <text x={data.goal.x} y={data.goal.z - 7} textAnchor="middle">
        目标
      </text>
      <path
        d="M0 -5L3 3 0 2 -3 3Z"
        fill="white"
        stroke="#001421"
        strokeWidth=".5"
        transform={'translate(' + data.x + ' ' + data.z + ') rotate(' + data.heading + ')'}
      />
    </svg>
  )
}
function OceanMap({ data }: { data: Hud }) {
  return (
    <svg
      viewBox="-100 -102 200 204"
      className="plan large-plan ocean-plan"
      aria-label="实时海域地图"
    >
      <rect x="-100" y="-102" width="200" height="204" fill="#093958" />
      {ports.map(([x, , z, w, , d]) => (
        <g key={z}>
          <rect x={x - w / 2} y={z - d / 2} width={w} height={d} fill="#476273" stroke="#92b6c2" />
          <path
            d={`M-17 ${z - d / 2}v${d}`}
            stroke="#d6e6eb"
            strokeWidth="1.4"
            strokeDasharray="3 2"
          />
        </g>
      ))}
      {obstacles.map(([x, , z, w, , d], i) => (
        <rect key={i} x={x - w / 2} y={z - d / 2} width={w} height={d} fill="#203547" />
      ))}
      <text x="0" y="-87" textAnchor="middle">
        北岸 · 灯塔
      </text>
      <text x="0" y="77" textAnchor="middle">
        南港 · 撤离区
      </text>
      <path d="M0 -50V-2" stroke="#8adcff" strokeDasharray="3 3" />
      {oceanCaches.map(({ x, z }, i) => (
        <rect
          key={i}
          x={x - 1.8}
          y={z - 1.8}
          width="3.6"
          height="3.6"
          fill={data.stocked[i] ? '#67eaff' : '#557589'}
        />
      ))}
      {data.vehicles?.map(({ x, z, kind }) => (
        <g key={kind} fill="#ffd277" transform={`translate(${x} ${z})`}>
          <circle r="2" />
          <text
            x={kind === 'car' || kind === 'plane' ? -3 : 3}
            y={kind === 'plane' ? 9 : 0}
            textAnchor={kind === 'car' || kind === 'plane' ? 'end' : 'start'}
          >
            {specs[kind].name}
          </text>
        </g>
      ))}
      <circle
        cx={data.goal.x}
        cy={data.goal.z}
        r="4"
        stroke="#66ffb0"
        strokeWidth="1.25"
        fill="none"
      />
      <path
        d="M0 -4L2.8 3 0 1 -2.8 3Z"
        transform={`translate(${data.x} ${data.z}) rotate(${data.heading})`}
        fill="white"
        stroke="#001421"
        strokeWidth=".4"
      />
    </svg>
  )
}
function SurveyMap({ data }: { data: Hud }) {
  return (
    <div className="map-overlay">
      <div className="atlas">
        <div className="map-title">
          <strong>{data.vehicles ? '北境海港' : '北境能源基地'}</strong>
          <span> N ↑</span>
        </div>
        {data.vehicles ? (
          <OceanMap data={data} />
        ) : expanded(data.operation) ? (
          <ExpansionMap data={data} />
        ) : (
          <svg viewBox="-36 -46 72 82" className="plan" aria-label="实时区域地图">
            <defs>
              <pattern id="grid" width="5" height="5" patternUnits="userSpaceOnUse">
                <path d="M5 0H0V5" fill="none" stroke="#415d72" strokeWidth=".2" />
              </pattern>
            </defs>
            <path
              d="M-32 32V-10H-11V-42H11V-10H32V32Z"
              fill="#122638"
              stroke="#92afc2"
              strokeWidth=".35"
            />
            <path d="M-32-10H-5 M5-10H32" stroke="#92afc2" strokeWidth=".8" />
            <rect x="-35" y="-45" width="70" height="80" fill="url(#grid)" />
            {[-1, 1].map((s) => (
              <g key={s} fill="#41546a">
                {[1, 19].map((z) => (
                  <rect key={z} x={s * 22 - 6.5} y={z - 6} width="13" height="12" />
                ))}
                {[-16, -24, -32, -39].map((z) => (
                  <rect key={z} x={s * 8 - 2} y={z - 1.7} width="4" height="3.4" />
                ))}
              </g>
            ))}
            <circle
              cx={exit.x}
              cy={exit.z}
              r={radius}
              fill="#5dfcbc24"
              stroke="#5dfcbc"
              strokeWidth=".4"
            />
            <text x="5" y="16" fill="#5dfcbc">
              撤离
            </text>
            <text x="13" y="-28">
              机房
            </text>
            {depotLadders.map((l) => (
              <g key={l.x}>
                <rect x={l.x - 2.5} y={l.z - 4} width="5" height="4" fill="#486477" />
                <rect x={l.x - 0.6} y={l.z} width="1.2" height="0.8" fill="#ffb41f" />
              </g>
            ))}
            {caches.map(({ x, z }, i) => (
              <g key={x} opacity={data.stocked[i] ? 1 : 0.36}>
                <rect x={x - 1.5} y={z - 1.5} width="3" height="3" fill="#7deaff" />
                <text x={x} y={z - 3} textAnchor="middle">
                  {!data.stocked[i] ? '已搜空' : data.opened[i] ? '有剩余' : '补给'}
                </text>
              </g>
            ))}
            {data.operation === 'storm' &&
              generators.map(({ x, z }, i) => (
                <g key={x} fill={data.online[i] ? '#69ef96' : '#ff798d'}>
                  <rect x={x - 2} y={z - 1.7} width="4" height="3.4" />
                  <text x={x} y={z + 5} textAnchor="middle">
                    {data.online[i] ? '已供电' : '待启动'}
                  </text>
                </g>
              ))}
            <g transform={'translate(0 ' + data.droneZ + ')'}>
              <path d="M0 -2L2 0 0 2-2 0Z" fill="#49ed85" />
              <text x="3" y="1" fill="#7affb8">
                {data.operation === 'rescue' ? '风筝' : '中继站'}
              </text>
            </g>
            {data.bots.map((bot, i) => (
              <circle
                key={i}
                cx={bot.x}
                cy={bot.z}
                r={bot.walking ? 1.45 : 1.1}
                fill={bot.synced ? '#59efa3' : '#ff445e'}
                stroke="#071a29"
                strokeWidth=".35"
              />
            ))}
            <g transform={'translate(' + data.x + ' ' + data.z + ') rotate(' + data.heading + ')'}>
              <circle r="3" fill="#fff3" />
              <path d="M0 -2.6L1.8 2 0 1 -1.8 2Z" fill="white" stroke="#001421" strokeWidth=".28" />
            </g>
          </svg>
        )}
        <div className="map-cargo">
          <BatteryCharging />
          电池 ×{data.battery}
          <Flame />
          暖包 ×{data.packs}
        </div>
        {expanded(data.operation) && (
          <small className="map-key">
            <span style={{ color: dropColors.ammo }}>◆ 弹药</span>
            <span style={{ color: dropColors.shield }}>◆ 修复</span>
            <span style={{ color: dropColors.barrier }}>◆ 力场</span>
            <br />▲ 战斗机　■ 炮台　⋈ 无人机
          </small>
        )}
        <small>
          {data.vehicles
            ? '白箭头是你 · 绿圈为目标 · 蓝方块为补给'
            : '白箭头是你　·　红点为失控机器　·　松开 Tab 关闭'}
        </small>
      </div>
    </div>
  )
}

export function RescueHud({ data }: { data: Hud }) {
  return (
    <>
      {expanded(data.operation) && (
        <div className="heat sector-status">
          {data.operation === 'cargo'
            ? '随身模块　' + data.records + ' / 2'
            : (data.operation === 'wind' ? '风塔' : '复位') +
              '　' +
              data.online.filter(Boolean).length +
              ' / 2'}
          <div>
            {data.barrier > 0
              ? '防护力场　' + Math.ceil(data.barrier) + ' s'
              : data.height < 0
                ? '地下通道'
                : data.height > 5.5
                  ? '瞭望塔'
                  : '绿色菱形　当前目标'}
          </div>
        </div>
      )}
      {['rescue', 'storm'].includes(data.operation) && (
        <div className={'heat' + (data.heat <= 20 ? ' freezing' : '')}>
          <div>
            <ThermometerSnowflake size={18} />
            保暖剩余 <strong>{Math.ceil(data.heat)} s</strong>
          </div>
          <progress max={heatSeconds} value={data.heat} />
          <div className="cargo">
            <BatteryCharging size={18} /> ×{data.battery} <Flame size={17} /> ×{data.packs}{' '}
            <kbd>Q</kbd>
          </div>
          {data.operation === 'storm' && (
            <div className="power">供电机组　{data.online.filter(Boolean).length} / 2</div>
          )}
        </div>
      )}
      {data.notice && <div className="notice">{data.notice}</div>}
      {data.map && <SurveyMap data={data} />}
    </>
  )
}
