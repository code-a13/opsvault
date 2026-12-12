package com.opsvault.issue;

import com.opsvault.issue.IssueDto.*;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api")
public class QueryController {

    private final IssueService issueService;

    public QueryController(IssueService issueService) {
        this.issueService = issueService;
    }

    @GetMapping("/modules/{moduleId}/queries")
    public List<QueryResponse> listByModule(@PathVariable Long moduleId) {
        return issueService.listQueriesByModule(moduleId);
    }

    @PostMapping("/queries")
    @ResponseStatus(HttpStatus.CREATED)
    public QueryResponse create(@Valid @RequestBody QueryRequest req) {
        return issueService.createQuery(req);
    }

    @PutMapping("/queries/{id}")
    public QueryResponse update(@PathVariable Long id, @Valid @RequestBody QueryRequest req) {
        return issueService.updateQuery(id, req);
    }

    @DeleteMapping("/queries/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        issueService.deleteQuery(id);
    }
}