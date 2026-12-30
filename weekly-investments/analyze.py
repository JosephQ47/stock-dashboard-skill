"""Use a CPU model to select a research path for each new disclosure."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
MODEL = "Qwen/Qwen2.5-1.5B-Instruct"
REVISION = "989aa7980e4cf806f80c7fef2b1adb7bc71aa306"
# Rank only causal mechanisms supported by the disclosure. Free-form model
# completions cannot introduce issuers, unannounced contracts or probabilities.
DRIVERS = [
    ("贴息", "如果融资成本下降促使企业新增设备采购，设备商订单才可能扩大。可对照贷款投放与采购合同。"),
    ("换新|消费品", "如果实际购买量增加且零售折扣没有同步扩大，补贴才更可能改善消费企业的毛利。"),
    ("电梯|设备更新", "如果地方项目进入集中采购，设备交付和安装服务可能增加。需核对中标单价是否覆盖新增成本。"),
    ("融资|募集|定增", "如果资金到位后采购仍延后，融资改善现金储备的时间会早于新增产能贡献利润的时间。"),
    ("中标|候选|招标", "如果合同价格锁定而材料成本上升，新增工程量也可能伴随较低的毛利率。"),
    ("投产|投运|并网|运营", "如果实际利用率低于预期，新增产能分摊的固定成本可能偏高，需观察运营数据。"),
    ("售电|风电|光伏|电厂", "如果结算电价走低，新增发电量带来的收入可能被部分抵消。"),
    ("工程|承建|验收|竣工", "如果付款与验收挂钩，施工进度领先于收款进度时，承包商要承担垫资压力。"),
    ("开工|核准|推介", "如果项目落实资金并开始采购，供应商才可能获得可交付的订单。"),
    ("项目|投资|资金", "如果实际付款进度落后于计划，项目对产业链的拉动也可能延后。"),
    (".", "如果要把这条信息用于盈利分析，还需核对实际交易主体、合同金额和兑现时间。"),
]
OUTPUT = ROOT / "research.js"


def read(path):
    return json.loads(path.read_text(encoding="utf8").split(" = ", 1)[1].strip().removesuffix(";"))


def run():
    rows = read(ROOT / "records.js")["records"]
    results = read(OUTPUT)
    pending = [r for r in rows if r["project"] + "|" + r["url"] not in results]
    if not pending:
        return
    import torch
    from transformers import AutoModelForCausalLM, AutoTokenizer

    torch.set_num_threads(2)
    tokenizer = AutoTokenizer.from_pretrained(MODEL, revision=REVISION)
    model = AutoModelForCausalLM.from_pretrained(MODEL, revision=REVISION, use_safetensors=True).eval()
    labels = "ABCDEFGHIJKL"

    tokens = [tokenizer.encode(k, add_special_tokens=False)[0] for k in labels]
    with torch.inference_mode():
        for row in pending:
            evidence = "，".join(row[k] for k in ("title", "stage", "scope", "detail", "amount"))
            options = [line for pattern, line in DRIVERS if re.search(pattern, evidence)]
            choices = "\n".join(f"{k}. {v}" for k, v in zip(labels, options))
            messages = [
                {"role": "system", "content": "根据公告内容判断最相关的产业研究方向。选择最值得验证的假设。只回答一个字母。\n" + choices},
                {"role": "user", "content": evidence[:600]},
            ]
            prompt = tokenizer.apply_chat_template(messages, tokenize=False, add_generation_prompt=True)
            inputs = tokenizer(prompt, return_tensors="pt")
            logits = model(**inputs).logits[0, -1, tokens[:len(options)]]
            index = int(logits.argmax())
            results[row["project"] + "|" + row["url"]] = {"hypothesis": options[index]}
            print(row["project"], index, flush=True)
    OUTPUT.write_text("const research = " + json.dumps(results, ensure_ascii=False, indent=2) + ";\n", encoding="utf8")


if __name__ == "__main__":
    run()
