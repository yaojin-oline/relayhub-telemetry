/**
 * Best-effort Chinese labels for Cloudflare geolocation values.
 * Cloudflare returns English/pinyin names (e.g. region "Guangdong", city "Shenzhen").
 * Anything not listed here is passed through unchanged, so unknown places still display.
 */

const REGIONS: Record<string, string> = {
  'beijing': '北京', 'tianjin': '天津', 'hebei': '河北', 'shanxi': '山西', 'inner mongolia': '内蒙古',
  'liaoning': '辽宁', 'jilin': '吉林', 'heilongjiang': '黑龙江', 'shanghai': '上海', 'jiangsu': '江苏',
  'zhejiang': '浙江', 'anhui': '安徽', 'fujian': '福建', 'jiangxi': '江西', 'shandong': '山东',
  'henan': '河南', 'hubei': '湖北', 'hunan': '湖南', 'guangdong': '广东', 'guangxi': '广西',
  'hainan': '海南', 'chongqing': '重庆', 'sichuan': '四川', 'guizhou': '贵州', 'yunnan': '云南',
  'tibet': '西藏', 'xizang': '西藏', 'shaanxi': '陕西', 'gansu': '甘肃', 'qinghai': '青海',
  'ningxia': '宁夏', 'xinjiang': '新疆', 'taiwan': '台湾', 'hong kong': '香港', 'macau': '澳门',
  'macao': '澳门',
};

const CITIES: Record<string, string> = {
  'beijing': '北京', 'shanghai': '上海', 'tianjin': '天津', 'chongqing': '重庆',
  'guangzhou': '广州', 'shenzhen': '深圳', 'dongguan': '东莞', 'foshan': '佛山', 'zhuhai': '珠海',
  'zhongshan': '中山', 'huizhou': '惠州', 'jiangmen': '江门', 'shantou': '汕头',
  'hangzhou': '杭州', 'ningbo': '宁波', 'wenzhou': '温州', 'shaoxing': '绍兴', 'jiaxing': '嘉兴',
  'jinhua': '金华', 'taizhou': '台州', 'huzhou': '湖州',
  'nanjing': '南京', 'suzhou': '苏州', 'wuxi': '无锡', 'changzhou': '常州', 'xuzhou': '徐州',
  'nantong': '南通', 'yangzhou': '扬州', 'yancheng': '盐城',
  'chengdu': '成都', 'mianyang': '绵阳', 'wuhan': '武汉', 'yichang': '宜昌',
  'changsha': '长沙', 'zhuzhou': '株洲', 'zhengzhou': '郑州', 'luoyang': '洛阳',
  'jinan': '济南', 'qingdao': '青岛', 'yantai': '烟台', 'weifang': '潍坊', 'zibo': '淄博',
  'linyi': '临沂', 'hefei': '合肥', 'wuhu': '芜湖', 'fuzhou': '福州', 'xiamen': '厦门',
  'quanzhou': '泉州', 'nanchang': '南昌', 'ganzhou': '赣州',
  'shenyang': '沈阳', 'dalian': '大连', 'harbin': '哈尔滨', 'changchun': '长春',
  'shijiazhuang': '石家庄', 'baoding': '保定', 'tangshan': '唐山', 'taiyuan': '太原',
  'xi\'an': '西安', 'xian': '西安', 'lanzhou': '兰州', 'xining': '西宁',
  'kunming': '昆明', 'guiyang': '贵阳', 'nanning': '南宁', 'guilin': '桂林', 'haikou': '海口',
  'sanya': '三亚', 'urumqi': '乌鲁木齐', 'lhasa': '拉萨', 'yinchuan': '银川', 'hohhot': '呼和浩特',
  'hong kong': '香港', 'macau': '澳门', 'macao': '澳门', 'taipei': '台北', 'kaohsiung': '高雄',
};

function lookup(table: Record<string, string>, raw: string | null): string | null {
  if (!raw) return raw;
  const hit = table[raw.toLowerCase()];
  return hit ? hit : raw;
}

export function zhRegion(country: string | null, region: string | null): string | null {
  return country === 'CN' || country === 'HK' || country === 'MO' || country === 'TW' ? lookup(REGIONS, region) : region;
}

export function zhCity(city: string | null): string | null {
  return lookup(CITIES, city);
}
