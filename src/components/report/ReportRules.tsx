import { ChevronDown } from 'lucide-react';

export default function ReportRules() {
  return (
    <details id="report-rules" className="border-border bg-muted/30 group rounded-lg border">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-medium">
        <span>《评论举报规则》</span>
        <ChevronDown
          className="report-chevron text-muted-foreground size-4 shrink-0 transition-transform duration-200"
          aria-hidden="true"
        />
      </summary>
      <div className="border-border text-muted-foreground space-y-4 border-t px-4 py-4 text-sm leading-6">
        <section className="space-y-2">
          <h3 className="text-foreground font-semibold">一、受理范围</h3>
          <p>本表单仅受理本站评论区中发布的内容，包括：</p>
          <ol className="list-decimal space-y-1 pl-5">
            <li>违反法律法规或公序良俗的内容；</li>
            <li>垃圾广告、引流、诈骗、赌博、色情低俗等内容；</li>
            <li>辱骂、人身攻击、骚扰、威胁等内容；</li>
            <li>泄露他人隐私、个人信息或敏感信息的内容；</li>
            <li>侵犯著作权、商标权、名誉权、肖像权、隐私权等合法权益的内容；</li>
            <li>其他明显违反本站评论规范的内容。</li>
          </ol>
        </section>

        <section className="space-y-2">
          <h3 className="text-foreground font-semibold">二、不受理范围</h3>
          <ol className="list-decimal space-y-1 pl-5">
            <li>仅因不同意他人观点而进行的举报；</li>
            <li>本站评论区之外的内容；</li>
            <li>无法定位到具体评论的举报；</li>
            <li>明显缺乏事实依据、重复提交或批量刷单式举报；</li>
            <li>要求删除合法批评、正常讨论或不同意见的举报。</li>
          </ol>
        </section>

        <section className="space-y-2">
          <h3 className="text-foreground font-semibold">三、举报材料</h3>
          <p>举报人应提供：</p>
          <ol className="list-decimal space-y-1 pl-5">
            <li>评论所在页面的准确 URL；</li>
            <li>被举报评论的原文、评论 ID、楼层或作者信息；</li>
            <li>对违规或侵权事实的具体说明；</li>
            <li>与举报内容相关的证据链接。</li>
          </ol>
          <p>
            涉及著作权、商标权等正式权利投诉的，举报人应说明权利人和代理人身份，并提供权属证明、授权文件和侵权比对材料。正式法律通知请发送至{' '}
            <a
              className="text-primary underline-offset-4 hover:underline"
              href="mailto:orderchaos@ordchaos.com"
            >
              orderchaos@ordchaos.com
            </a>
            ，不要在本表单中提交身份证件扫描件。
          </p>
        </section>

        <section className="space-y-2">
          <h3 className="text-foreground font-semibold">四、处理流程</h3>
          <ol className="list-decimal space-y-1 pl-5">
            <li>收到举报后，我们会在 3 个工作日内进行初步查看；</li>
            <li>对材料不完整的举报，可能通过联系邮箱要求补充；</li>
            <li>对符合要求的举报，我们会根据情况采取隐藏、删除、断开链接、限制账号等措施；</li>
            <li>对复杂或需要进一步核实的举报，处理时间可能延长；</li>
            <li>处理结果通常通过举报人留下的邮箱或提交记录反馈。</li>
          </ol>
        </section>

        <section className="space-y-2">
          <h3 className="text-foreground font-semibold">五、恶意举报与滥用</h3>
          <p>举报应当真实、善意、有事实依据。以下行为可能被拒绝处理，并视情况限制提交：</p>
          <ol className="list-decimal space-y-1 pl-5">
            <li>明知内容不违规仍反复举报；</li>
            <li>伪造材料、冒用他人身份或权利人身份；</li>
            <li>批量提交、重复提交、恶意占用处理资源；</li>
            <li>利用举报打击正常批评、竞争对象或其他用户；</li>
            <li>其他明显滥用举报机制的行为。</li>
          </ol>
        </section>

        <section className="space-y-2">
          <h3 className="text-foreground font-semibold">六、隐私与信息安全</h3>
          <p>举报信息仅用于核验、处理、回复和安全审计，不对外公开。</p>
          <p>
            举报数据存储于本站自建的 rform
            表单服务，仅限有处理权限的人员访问；详细处理规则见《个人信息处理说明》。
          </p>
          <p>
            请勿在举报内容或证据链接中主动提交与处理无关的身份证号、住址、电话号码、银行卡号等敏感信息。
          </p>
        </section>

        <section className="space-y-2">
          <h3 className="text-foreground font-semibold">七、反通知与申诉</h3>
          <p>
            被处理的评论作者如认为内容不构成违规或侵权，可发送邮件至{' '}
            <a
              className="text-primary underline-offset-4 hover:underline"
              href="mailto:orderchaos@ordchaos.com"
            >
              orderchaos@ordchaos.com
            </a>
            。
          </p>
          <p>邮件标题建议：举报投诉反通知 + 申诉人姓名 + 申诉事由</p>
          <p>请在正文说明申诉理由，并附相关证明材料。我们会在核实后依法依规处理。</p>
        </section>

        <section className="space-y-2">
          <h3 className="text-foreground font-semibold">八、规则变更</h3>
          <p>本规则可能根据实际运营和法律法规要求更新。更新后的规则自公布之日起生效。</p>
          <p>本规则不构成法律意见。涉及正式法律争议的，请咨询专业律师或通过正式法律途径处理。</p>
        </section>
      </div>
    </details>
  );
}
