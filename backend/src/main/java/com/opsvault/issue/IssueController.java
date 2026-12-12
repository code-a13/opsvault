package com.opsvault.issue;

import com.opsvault.issue.IssueDto.*;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api")
public class IssueController {

    private final IssueService issueService;

    public IssueController(IssueService issueService) {
        this.issueService = issueService;
    }

    @GetMapping("/modules/{moduleId}/issues")
    public List<IssueSummary> listByModule(@PathVariable Long moduleId) {
        return issueService.listByModule(moduleId);
    }

    @GetMapping("/issues/{id}")
    public IssueDetail getDetail(@PathVariable Long id) {
        return issueService.getDetail(id);
    }

    @PostMapping("/issues")
    @ResponseStatus(HttpStatus.CREATED)
    public IssueSummary create(@Valid @RequestBody IssueRequest req) {
        return issueService.createIssue(req);
    }

    @PutMapping("/issues/{id}")
    public IssueSummary update(@PathVariable Long id, @Valid @RequestBody IssueRequest req) {
        return issueService.updateIssue(id, req);
    }

    @DeleteMapping("/issues/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        issueService.deleteIssue(id);
    }
}